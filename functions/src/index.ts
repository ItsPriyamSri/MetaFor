import { randomUUID } from 'node:crypto';
import { setGlobalOptions } from 'firebase-functions/v2';
import { z } from 'zod';
import { REGION } from './config/limits';
import { LanguageCodeSchema } from '../../shared/src/schemas/common';
import { ClientErrorReportSchema, HealthRequestSchema, type HealthResponse } from '../../shared/src/schemas/health';
import { secureCallable } from './modules/platform/callable';
import { log } from './modules/platform/logger';
import { recordVerdict } from './modules/platform/records';
import { revokeSessions } from './modules/platform/session';
import { firestore } from './modules/platform/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { AI_SECRETS, judgeModule, judgeWithBrokenPrimary, lastProvider } from './services';
import { accountState, childReports, parentLinkWrites, consentWrites, guardianLinkWrites, progressWrite, requireCoreConsent, roleWrite } from './modules/account/account';
import { ConsentRequestSchema, LinkChildSchema, SaveProgressSchema, SetRoleSchema, type AccountState, type ChildReport, type ConsentResponse } from '../../shared/src/schemas/account';
import { FeedbackRequestSchema, adjustLevel, type FeedbackResponse } from '../../shared/src/schemas/learn';

setGlobalOptions({ region: REGION, maxInstances: 10 });

/** Health check: exercises auth-optional access, rate limiting and idempotency end to end (UVC-0). */
export const health = secureCallable(
  { name: 'health', schema: HealthRequestSchema, bucket: 'default', requireAuth: false, idempotent: true },
  async () => {
    const response: HealthResponse = { ok: true, region: REGION, serverTime: new Date().toISOString() };
    return { response };
  },
);

/** Crash reports from the React error boundary (T0.4.5). Redacted by the logger. */
export const logClientError = secureCallable(
  { name: 'logClientError', schema: ClientErrorReportSchema, bucket: 'clientError', requireAuth: false, idempotent: false },
  async (report, ctx) => {
    log('error', 'client.error', ctx.log, report);
    return { response: { ok: true } };
  },
);

const JudgeDemoSchema = z.object({
  topic: z.string().trim().min(2).max(120),
  claim: z.string().trim().min(5).max(500),
  language: LanguageCodeSchema,
  /** Dev test of the Gemini → Groq fallback: breaks the primary model name for this one call. */
  forceFallback: z.boolean().default(false),
});

/**
 * Developer demo of the LLM-as-judge (UVC-0 step 8): judge a single claim about a topic.
 * Signed-in users only (rate-limited); `forceFallback` breaks Gemini for one call to prove the Groq fallback.
 */
export const devJudgeDemo = secureCallable(
  {
    name: 'devJudgeDemo',
    schema: JudgeDemoSchema,
    bucket: 'generate',
    requireAuth: true,
    idempotent: false,
    secrets: AI_SECRETS,
  },
  async (input, ctx) => {
    const judge = input.forceFallback ? judgeWithBrokenPrimary() : judgeModule();
    const verdict = await judge.judge({
      outputType: 'message',
      outputId: randomUUID(),
      output: { claim: input.claim },
      evidence: { topic: input.topic, objective: `A correct, relevant statement about ${input.topic}` },
      language: input.language,
      requestId: ctx.requestId,
    });
    await recordVerdict(verdict, { requestId: ctx.requestId, attempt: 1, action: verdict.overallPass ? 'served' : 'rejected' });
    return {
      response: {
        servedBy: verdict.judgePromptVersion && lastProvider(),
        overallPass: verdict.overallPass,
        failedCriteria: verdict.failedCriteria,
        accuracy: { score: verdict.accuracy.score, reason: verdict.accuracy.reason },
        relevance: { score: verdict.relevance.score, reason: verdict.relevance.reason },
      },
    };
  },
);

/** Feedback module (M4): stores the report and returns the bounded level adjustment. Idempotent. */
export const submitFeedback = secureCallable(
  { name: 'submitFeedback', schema: FeedbackRequestSchema, bucket: 'feedback', requireAuth: true, idempotent: true },
  async (input, ctx) => {
    const levelOffset = adjustLevel(input.rating, input.currentLevelOffset);
    const ref = firestore().collection('feedback').doc();
    const response: FeedbackResponse = { levelOffset, changed: levelOffset !== input.currentLevelOffset };
    // Signed-in learners: the adjustment is saved on the profile (M4 → M2), so it follows them.
    const userRef = ctx.uid ? firestore().collection('users').doc(ctx.uid) : null;
    return {
      response,
      commit: (tx) => {
        if (userRef) tx.set(userRef, { levelOffset }, { merge: true });
        tx.set(ref, {
          screen: input.screen, rating: input.rating, text: input.text ?? '', topic: input.topic ?? '',
          conceptTitle: input.conceptTitle ?? '', language: input.language, isErrorReport: input.rating === 'factuallyWrong',
          levelOffsetBefore: input.currentLevelOffset, levelOffsetAfter: levelOffset,
          uidHash: ctx.log.uidHash, requestId: ctx.requestId, ts: FieldValue.serverTimestamp(),
        });
      },
    };
  },
);

// ---- Account: consent (M9) and progress (M2), signed-in learners only ----
export const recordConsent = secureCallable(
  { name: 'recordConsent', schema: ConsentRequestSchema, bucket: 'default', requireAuth: true, sensitive: true, idempotent: true },
  async (input, ctx) => {
    const { status, commit, guardianLink } = consentWrites(firestore(), ctx.uid as string, input);
    const response: ConsentResponse = guardianLink ? { status, guardianLink } : { status };
    return { response, commit };
  },
);

export const saveProgress = secureCallable(
  { name: 'saveProgress', schema: SaveProgressSchema, bucket: 'default', requireAuth: true, idempotent: true },
  async (input, ctx) => {
    const db = firestore();
    await requireCoreConsent(db, ctx.uid as string);
    const commit = await progressWrite(db, ctx.uid as string, input);
    return { response: { ok: true }, commit };
  },
);

export const getAccount = secureCallable(
  { name: 'getAccount', schema: z.object({}).passthrough(), bucket: 'default', requireAuth: true, idempotent: false },
  async (_input, ctx) => {
    const response: AccountState = await accountState(firestore(), ctx.uid as string);
    return { response };
  },
);

export * from './flow';

// ---- Roles + parental control ----
export const setRole = secureCallable(
  { name: 'setRole', schema: SetRoleSchema, bucket: 'default', requireAuth: true, sensitive: true, idempotent: true },
  async (input, ctx) => ({ response: { ok: true }, commit: roleWrite(firestore(), ctx.uid as string, input.role) }),
);

/** Parent scanned the child's QR: link + guardian consent in one atomic write. */
export const linkChild = secureCallable(
  { name: 'linkChild', schema: LinkChildSchema, bucket: 'default', requireAuth: true, sensitive: true, idempotent: true },
  async (input, ctx) => {
    const { childUid, commit } = await guardianLinkWrites(firestore(), ctx.uid as string, input.token, input.purposes, input.noticeVersion);
    return { response: { ok: true, childUid }, commit };
  },
);

/** Parent dashboard: linked children's progress, sessions and activity log. */
export const getChildren = secureCallable(
  { name: 'getChildren', schema: z.object({}).passthrough(), bucket: 'default', requireAuth: true, idempotent: false },
  async (_input, ctx) => {
    const response: ChildReport[] = await childReports(firestore(), ctx.uid as string);
    return { response };
  },
);

/** Student menu → Parental control: a fresh QR link + whether a parent is already linked. */
export const createParentLink = secureCallable(
  { name: 'createParentLink', schema: z.object({ idempotencyKey: z.string().uuid() }), bucket: 'default', requireAuth: true, sensitive: true, idempotent: true },
  async (_input, ctx) => {
    const { link, guardianUid, commit } = await parentLinkWrites(firestore(), ctx.uid as string);
    return { response: { link, linked: guardianUid !== null }, commit };
  },
);

/** Server-side sign-out (mentor feedback: session protection): revokes all refresh tokens. */
export const endSession = secureCallable(
  { name: 'endSession', schema: z.object({}).passthrough(), bucket: 'default', requireAuth: true, idempotent: false },
  async (_input, ctx) => {
    await revokeSessions(ctx.uid as string);
    return { response: { ok: true } };
  },
);
