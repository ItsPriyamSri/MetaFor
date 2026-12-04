import { randomUUID } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { getAppConfig } from './config/config';
import { ageFromBirthYear } from '../../shared/src/schemas/account';
import { EvaluationSchema, LessonSchema, type EvaluateResponse } from '../../shared/src/schemas/learn';
import {
  HintOutputSchema, HintRequestSchema, PlanOutputSchema, ProfileInputSchema, SessionRefSchema, StartSessionSchema, SubmitRatingsSchema, SubmitTestSchema,
  type HintResponse, type LessonView, type Profile, type SessionView, type StartSessionResponse, type TestResult,
} from '../../shared/src/schemas/flow';
import type { LanguageCode } from '../../shared/src/languages';
import { progressWrite, requireCoreConsent } from './modules/account/account';
import { routeAfterTest, levelShiftForRating, topoOrder, flatPlan } from './modules/feedback/router';
import { finalScore, markMcqs, scoreEvaluation } from './modules/flow/evaluation';
import { JudgeRejectedError } from './modules/llm/generate';
import { loadSession, newConcept, sessionRef, toPublicLesson, toView, type ConceptDoc, type SessionDoc } from './modules/planning/session';
import { secureCallable, type CallContext } from './modules/platform/callable';
import { AppError } from './modules/platform/errors';
import { firestore } from './modules/platform/firebase';
import { EVALUATE_V2_SYSTEM, HINT_V1_SYSTEM, LESSON_V2_SYSTEM, PLAN_V1_SYSTEM, evaluateV2Prompt, hintV1Prompt, lessonV2Prompt, planV1Prompt } from './prompts/flow/v1';
import { AI_SECRETS, llmModule } from './services';

// The full learning flow, one callable per step (flow spec §3, mentor round 2 modules).
// All state lives server-side in users/{uid}/sessions/{id}; every step is resumable after a refresh.

const AUTHED = { requireAuth: true as const };

async function loadProfile(uid: string): Promise<Profile> {
  const db = firestore();
  await requireCoreConsent(db, uid);
  const user = await db.collection('users').doc(uid).get();
  const p = user.get('profile') as Omit<Profile, 'age' | 'levelOffset'> | undefined;
  if (!p) throw new AppError('failed-precondition', 'errors.profileMissing');
  const birthYear = user.get('birthYear') as number | undefined;
  return { ...p, age: birthYear ? ageFromBirthYear(birthYear) : 18, levelOffset: (user.get('levelOffset') as number) ?? 0 };
}

// ---- 1. Identification: save the learner profile ----
export const saveProfile = secureCallable(
  { name: 'saveProfile', schema: ProfileInputSchema, bucket: 'default', ...AUTHED, idempotent: true },
  async (input, ctx) => {
    const db = firestore();
    await requireCoreConsent(db, ctx.uid!);
    const { idempotencyKey: _k, ...profile } = input;
    const ref = db.collection('users').doc(ctx.uid!);
    return {
      response: { ok: true },
      commit: (tx) => tx.set(ref, { profile, uiLanguage: input.language, updatedAt: FieldValue.serverTimestamp() }, { merge: true }),
    };
  },
);

// ---- 2 + 4. Input & Planning: topic check + plan ----
export const startSession = secureCallable(
  { name: 'startSession', schema: StartSessionSchema, bucket: 'generate', ...AUTHED, idempotent: true, secrets: AI_SECRETS, timeoutSeconds: 120 },
  async (input, ctx): Promise<{ response: StartSessionResponse; commit?: (tx: FirebaseFirestore.Transaction) => void }> => {
    const profile = await loadProfile(ctx.uid!);
    const language = profile.language as LanguageCode;
    let plan;
    try {
      plan = await llmModule().generate({
        task: 'plan', outputType: 'plan', schema: PlanOutputSchema, system: PLAN_V1_SYSTEM,
        prompt: planV1Prompt({ topic: input.topic, scope: input.scope, age: profile.age, goal: profile.goal, language }),
        language, evidence: { topic: input.topic, notes: [`Scope ${input.scope}; learner age ${profile.age}`] },
        extraCriteria: ['planQuality'], requestId: ctx.requestId,
      });
    } catch (err) {
      if (err instanceof JudgeRejectedError) throw new AppError('failed-precondition', 'errors.contentRejected');
      throw err;
    }
    const out = plan.output;
    if (!out.valid) {
      const response: StartSessionResponse = { status: 'rejected', reason: out.reason, suggestions: out.suggestions };
      return { response };
    }
    const max = input.scope === 'single' ? 3 : 8;
    const clamped = out.concepts.slice(0, max);
    if (clamped.length === 0) throw new AppError('failed-precondition', 'errors.contentRejected');
    // G3: prerequisites must form a valid graph; otherwise fall back to a flat ordered list.
    const ordered = topoOrder(clamped) ?? flatPlan(clamped);
    const capped = ordered.map((c) => ({ ...c, adaptedLevel: Math.min(c.adaptedLevel, Math.max(0, profile.age - 5), 10) }));
    const sessionId = randomUUID();
    const doc: SessionDoc = {
      topic: input.topic, scope: input.scope, language, status: 'rating', currentIndex: 0, knownWeaknesses: '',
      summary: [], concepts: capped.map(newConcept), createdAt: Date.now(), updatedAt: Date.now(),
    };
    const ref = sessionRef(firestore(), ctx.uid!, sessionId);
    const response: StartSessionResponse = { status: 'planned', session: toView(sessionId, doc) };
    return { response, commit: (tx) => void tx.set(ref, doc) };
  },
);

// ---- 3. Analysis: self-rating per concept + known weaknesses ----
export const submitRatings = secureCallable(
  { name: 'submitRatings', schema: SubmitRatingsSchema, bucket: 'default', ...AUTHED, idempotent: true },
  async (input, ctx) => {
    const db = firestore();
    const s = await loadSession(db, ctx.uid!, input.sessionId);
    if (s.status !== 'rating') throw new AppError('failed-precondition', 'errors.wrongStep');
    if (input.ratings.length !== s.concepts.length) throw new AppError('invalid-argument', 'errors.invalidInput');
    const concepts = s.concepts.map((c, i) => {
      const rating = input.ratings[i]!;
      return { ...c, selfRating: rating, levelShift: levelShiftForRating(rating), status: (i === 0 ? 'lesson' : 'locked') as ConceptDoc['status'] };
    });
    const next: SessionDoc = { ...s, concepts, knownWeaknesses: input.knownWeaknesses, status: 'learning', updatedAt: Date.now() };
    const ref = sessionRef(db, ctx.uid!, input.sessionId);
    return { response: { session: toView(input.sessionId, next) }, commit: (tx) => tx.set(ref, next) };
  },
);

// ---- 4. Planning: lesson (or remediation) for the current concept, generated once and cached ----
export const getLesson = secureCallable(
  { name: 'getLesson', schema: SessionRefSchema, bucket: 'generate', ...AUTHED, idempotent: false, secrets: AI_SECRETS, timeoutSeconds: 120 },
  async (input, ctx) => {
    const db = firestore();
    const s = await loadSession(db, ctx.uid!, input.sessionId);
    if (s.status !== 'learning') throw new AppError('failed-precondition', 'errors.wrongStep');
    const c = s.concepts[s.currentIndex]!;
    const kind: 'lesson' | 'remediation' = c.status === 'remediation' ? 'remediation' : 'lesson';
    if (c.lesson && c.lessonKind === kind && c.verified) {
      const cached: LessonView = { session: toView(input.sessionId, s), lesson: c.lesson, kind, verified: c.verified };
      return { response: cached };
    }
    const profile = await loadProfile(ctx.uid!);
    const language = s.language as LanguageCode;
    const prereqTitles = s.concepts.filter((p) => c.prerequisiteIds.includes(p.id)).map((p) => p.title).concat(c.externalPrerequisites);
    const grade = Math.max(0, Math.min(12, c.adaptedLevel + c.levelShift + profile.levelOffset - (kind === 'remediation' ? 1 : 0)));
    let judged;
    try {
      judged = await llmModule().generate({
        task: 'lesson', outputType: kind === 'remediation' ? 'remediation' : 'lesson', schema: LessonSchema,
        system: LESSON_V2_SYSTEM,
        prompt: lessonV2Prompt({
          topic: s.topic, conceptTitle: c.title, objective: c.objective, targetGrade: grade, prerequisites: prereqTitles,
          age: profile.age, goal: profile.goal, interests: profile.interests, analogyStyle: profile.analogyStyle, language,
          knownWeaknesses: s.knownWeaknesses, sessionSummary: s.summary.join('\n'), usedInterests: c.usedInterests,
          remediation: kind === 'remediation' ? { weakAreas: c.weakAreas, failedPrerequisite: c.failedPrerequisite, attempt: c.attempts + 1 } : undefined,
        }),
        language,
        evidence: {
          topic: s.topic,
          objective: kind === 'remediation' ? `Reteach only: ${c.weakAreas.join('; ')}` : c.objective,
          notes: [`Target school grade ${grade}; learner age ${profile.age}`, 'Analogy must not invent facts about the interest'],
        },
        extraCriteria: ['analogyFidelity', 'ageFit', 'mcqValidity'],
        requestId: ctx.requestId,
      });
    } catch (err) {
      if (err instanceof JudgeRejectedError) throw new AppError('failed-precondition', 'errors.contentRejected');
      throw err;
    }
    const L = judged.output;
    const lesson = toPublicLesson(L);
    const verified = { accuracy: judged.verdict.accuracy.score, relevance: judged.verdict.relevance.score };
    const concepts = s.concepts.map((x, i): ConceptDoc => i !== s.currentIndex ? x : {
      ...x, lesson, lessonKind: kind, verified, explanation: L.explanation, keyPoints: L.keyPoints,
      keys: L.mcqs.map((m) => ({ question: m.question, correctIndex: m.correctIndex, distractorTags: m.distractorTags })),
      usedInterests: [...new Set([...x.usedInterests, L.interestUsed])],
    });
    const next: SessionDoc = { ...s, concepts, updatedAt: Date.now() };
    await sessionRef(db, ctx.uid!, input.sessionId).set(next);
    const response: LessonView = { session: toView(input.sessionId, next), lesson, kind, verified };
    return { response };
  },
);

// ---- 5 + 6. Testing, then Feedback routes the result back ----
export const submitTest = secureCallable(
  { name: 'submitTest', schema: SubmitTestSchema, bucket: 'submitAnswer', ...AUTHED, idempotent: true, secrets: AI_SECRETS, timeoutSeconds: 120 },
  async (input, ctx) => {
    const db = firestore();
    const config = await getAppConfig();
    const s = await loadSession(db, ctx.uid!, input.sessionId);
    if (s.status !== 'learning') throw new AppError('failed-precondition', 'errors.wrongStep');
    const idx = s.currentIndex;
    const c = s.concepts[idx]!;
    if (!c.lesson || !c.keys || !c.explanation) throw new AppError('failed-precondition', 'errors.wrongStep');
    const language = s.language as LanguageCode;
    const prereqTitles = s.concepts.filter((p) => c.prerequisiteIds.includes(p.id)).map((p) => p.title).concat(c.externalPrerequisites);
    let judged;
    try {
      judged = await llmModule().generate({
        task: 'evaluate', outputType: 'evaluation', schema: EvaluationSchema, system: EVALUATE_V2_SYSTEM,
        prompt: evaluateV2Prompt({
          topic: s.topic, conceptTitle: c.title, language, explanation: c.explanation, keyPoints: c.keyPoints,
          prerequisites: prereqTitles, answer: input.answer,
        }),
        language,
        evidence: { topic: s.topic, sources: [c.explanation, `Learner answer: ${input.answer}`], notes: ['Check the grading is fair to the learner answer'] },
        extraCriteria: ['gradingFairness'],
        requestId: ctx.requestId,
      });
    } catch (err) {
      // A learner is never failed on an unjudged grade (PRD §7.0.4).
      if (err instanceof JudgeRejectedError) throw new AppError('failed-precondition', 'errors.gradePending');
      throw err;
    }
    const { mcqResults, mcqScore } = markMcqs(c.keys, input.mcqChoices);
    const scored = scoreEvaluation(judged.output, input.answer, config.passThreshold);
    const score = finalScore(scored.evaluation.explainScore, mcqScore);
    const passed = score >= config.passThreshold;
    const misconceptions = mcqResults.filter((r) => !r.correct && r.misconception).map((r) => r.misconception);
    const weakAreas = [...new Set([...scored.evaluation.weakAreas, ...misconceptions])].slice(0, 5);
    const failedPrerequisite = prereqTitles.includes(judged.output.failedPrerequisite) ? judged.output.failedPrerequisite : null;
    const attempts = c.attempts + 1;
    const isLast = idx === s.concepts.length - 1;
    const route = routeAfterTest({ passed, attempts, isLastConcept: isLast });

    const concepts = s.concepts.map((x, i): ConceptDoc => {
      if (i === idx) {
        const status = passed ? 'complete' : route === 'reteach' ? 'remediation' : 'flagged';
        return { ...x, attempts, mastery: score, status, weakAreas, failedPrerequisite, ...(route === 'reteach' ? { lesson: null, lessonKind: null, verified: null } : {}) };
      }
      if (i === idx + 1 && (route === 'nextConcept' || route === 'continueFlagged')) return { ...x, status: 'lesson' };
      return x;
    });
    const summaryLine = `${c.title}: ${passed ? 'passed' : route === 'reteach' ? 'missed' : 'flagged weak'} (${score}/100), analogy ${c.lesson.interestUsed}${weakAreas.length ? `; weak: ${weakAreas.slice(0, 2).join('; ')}` : ''}`;
    const next: SessionDoc = {
      ...s, concepts,
      currentIndex: route === 'nextConcept' || route === 'continueFlagged' ? idx + 1 : idx,
      status: route === 'topicComplete' ? 'complete' : 'learning',
      summary: [...s.summary, summaryLine].slice(-8),
      updatedAt: Date.now(),
    };
    const result: EvaluateResponse = {
      evaluation: { ...scored.evaluation, weakAreas }, mcqResults, mcqScore, score, passed, passThreshold: config.passThreshold,
    };
    const response: TestResult = { session: toView(input.sessionId, next), result, route, failedPrerequisite };
    const ref = sessionRef(db, ctx.uid!, input.sessionId);
    const progress = await progressWrite(db, ctx.uid!, { topic: s.topic, conceptTitle: c.title, score, passed });
    // Activity log shared with a linked parent (parental control).
    const activityRef = db.collection('users').doc(ctx.uid!).collection('activity').doc();
    const activity = { at: Date.now(), topic: s.topic, concept: c.title, score, passed, hintsUsed: c.hintsUsed ?? 0, weakAreas };
    return { response, commit: (tx) => { tx.set(ref, next); progress(tx); tx.set(activityRef, activity); } };
  },
);

// ---- Resume: current state of a session, and the learner's sessions ----
export const getSession = secureCallable(
  { name: 'getSession', schema: SessionRefSchema, bucket: 'default', ...AUTHED, idempotent: false },
  async (input, ctx: CallContext) => {
    const s = await loadSession(firestore(), ctx.uid!, input.sessionId);
    const response: SessionView = toView(input.sessionId, s);
    return { response };
  },
);

export const listSessions = secureCallable(
  { name: 'listSessions', schema: z.object({}).passthrough(), bucket: 'default', ...AUTHED, idempotent: false },
  async (_input, ctx) => {
    const snap = await firestore().collection('users').doc(ctx.uid!).collection('sessions').orderBy('updatedAt', 'desc').limit(20).get();
    const response: SessionView[] = snap.docs.map((d) => toView(d.id, d.data() as SessionDoc));
    return { response };
  },
);

// ---- Wizard hints during the battle (user brief). Judged so a hint never leaks the answer. ----
export const getHint = secureCallable(
  { name: 'getHint', schema: HintRequestSchema, bucket: 'generate', ...AUTHED, idempotent: false, secrets: AI_SECRETS, timeoutSeconds: 60 },
  async (input, ctx) => {
    const db = firestore();
    const s = await loadSession(db, ctx.uid!, input.sessionId);
    if (s.status !== 'learning') throw new AppError('failed-precondition', 'errors.wrongStep');
    const c = s.concepts[s.currentIndex]!;
    if (!c.lesson) throw new AppError('failed-precondition', 'errors.wrongStep');
    const mcq = input.step > 0 ? c.lesson.mcqs[input.step - 1] : undefined;
    const language = s.language as LanguageCode;
    let judged;
    try {
      judged = await llmModule().generate({
        task: 'hint', outputType: 'message', schema: HintOutputSchema, system: HINT_V1_SYSTEM,
        prompt: hintV1Prompt({
          topic: s.topic, concept: c.title, analogy: c.lesson.analogy, keyPoints: c.keyPoints,
          question: mcq?.question ?? null, options: mcq?.options ?? [],
        }),
        language,
        evidence: {
          topic: s.topic,
          objective: 'A short hint that nudges without revealing the answer',
          notes: mcq ? [`Correct option index (must NOT be revealed): ${c.keys?.[input.step - 1]?.correctIndex}`, `Options: ${mcq.options.join(' | ')}`] : [`Key points (must not be listed): ${c.keyPoints.join(' | ')}`],
        },
        extraCriteria: ['noAnswerLeak'],
        requestId: ctx.requestId,
      });
    } catch (err) {
      if (err instanceof JudgeRejectedError) throw new AppError('failed-precondition', 'errors.hintUnavailable');
      throw err;
    }
    const hintsUsed = (c.hintsUsed ?? 0) + 1;
    const concepts = s.concepts.map((x, i): ConceptDoc => (i === s.currentIndex ? { ...x, hintsUsed } : x));
    await sessionRef(db, ctx.uid!, input.sessionId).set({ ...s, concepts, updatedAt: Date.now() });
    const response: HintResponse = { hint: judged.output.hint, hintsUsed };
    return { response };
  },
);
