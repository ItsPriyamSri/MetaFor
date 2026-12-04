// End-to-end flow test against the Firebase emulators with the REAL AI layer (Gemini → Groq fallback).
// Run: firebase emulators:exec --only auth,firestore,functions "node functions/test/e2e/flow.e2e.mjs"
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const PROJECT = process.env.GCLOUD_PROJECT ?? 'metafor-101';
const FN = (name) => `http://127.0.0.1:5001/${PROJECT}/asia-south1/${name}`;
const results = [];

async function signUp() {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
  });
  return (await res.json()).idToken;
}

async function call(token, name, data) {
  const started = Date.now();
  const res = await fetch(FN(name), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ data }),
  });
  const body = await res.json();
  return { ms: Date.now() - started, ...body };
}

function step(name, fn) {
  return fn().then(
    (detail) => { results.push(['PASS', name, detail ?? '']); },
    (err) => { results.push(['FAIL', name, err.message]); throw err; },
  );
}

const token = await signUp();
let session, lesson;

try {
  await step('unauthenticated call is rejected', async () => {
    const r = await call(null, 'listSessions', {});
    assert.equal(r.error?.status, 'UNAUTHENTICATED');
  });

  await step('learning before consent is rejected', async () => {
    const r = await call(token, 'saveProfile', {
      idempotencyKey: randomUUID(), displayName: 'Test', goal: 'school', interests: ['cricket'], analogyStyle: 'playByPlay', language: 'hinglish',
    });
    assert.equal(r.error?.message, 'errors.consentRequired');
  });

  await step('under-18 consent needs a guardian', async () => {
    const r = await call(token, 'recordConsent', {
      idempotencyKey: randomUUID(), birthYear: new Date().getFullYear() - 14, noticeVersion: 'v1', language: 'hinglish',
      purposes: { core: true, voice: false, aggregates: false, reminders: true },
    });
    assert.equal(r.result.status, 'guardianRequired');
  });

  await step('adult consent granted', async () => {
    const r = await call(token, 'recordConsent', {
      idempotencyKey: randomUUID(), birthYear: 2005, noticeVersion: 'v1', language: 'hinglish',
      purposes: { core: true, voice: true, aggregates: false, reminders: true },
    });
    assert.equal(r.result.status, 'granted');
  });

  await step('profile saved (identification)', async () => {
    const r = await call(token, 'saveProfile', {
      idempotencyKey: randomUUID(), displayName: 'Aarav', goal: 'school', interests: ['cricket', 'cooking'], analogyStyle: 'playByPlay', language: 'hinglish',
    });
    assert.equal(r.result.ok, true);
    const acc = await call(token, 'getAccount', {});
    assert.equal(acc.result.profile.displayName, 'Aarav');
  });

  await step('unsafe/nonsense topic is rejected with suggestions (input guardrail)', async () => {
    const r = await call(token, 'startSession', { idempotencyKey: randomUUID(), topic: 'asdfgh qwerty zzz', scope: 'single' });
    assert.equal(r.result.status, 'rejected', JSON.stringify(r).slice(0, 300));
    return `${r.ms} ms`;
  });

  await step('plan created (input + planning)', async () => {
    const r = await call(token, 'startSession', { idempotencyKey: randomUUID(), topic: "Newton's third law", scope: 'single' });
    assert.equal(r.result.status, 'planned', JSON.stringify(r).slice(0, 300));
    session = r.result.session;
    assert.ok(session.concepts.length >= 1 && session.concepts.length <= 3);
    assert.equal(session.status, 'rating');
    return `${session.concepts.length} concepts, ${r.ms} ms`;
  });

  await step('lesson before rating is rejected (step order)', async () => {
    const r = await call(token, 'getLesson', { sessionId: session.sessionId });
    assert.equal(r.error?.message, 'errors.wrongStep');
  });

  await step('self-rating (analysis)', async () => {
    const r = await call(token, 'submitRatings', {
      idempotencyKey: randomUUID(), sessionId: session.sessionId, ratings: session.concepts.map(() => 2), knownWeaknesses: 'I mix up which force acts on which object',
    });
    assert.equal(r.result.session.status, 'learning');
    assert.equal(r.result.session.concepts[0].status, 'lesson');
  });

  await step('lesson generated, judged, keys hidden (planning)', async () => {
    const r = await call(token, 'getLesson', { sessionId: session.sessionId });
    assert.ok(r.result, JSON.stringify(r).slice(0, 300));
    lesson = r.result.lesson;
    assert.equal(lesson.language, 'hinglish');
    assert.ok(lesson.mcqs.length >= 3);
    assert.ok(lesson.mcqs.every((m) => !('correctIndex' in m) && !('distractorTags' in m)));
    assert.ok(r.result.verified.accuracy >= 80);
    return `${r.ms} ms, interest ${lesson.interestUsed}, judge ${r.result.verified.accuracy}/${r.result.verified.relevance}`;
  });

  await step('lesson is cached (no regeneration)', async () => {
    const r = await call(token, 'getLesson', { sessionId: session.sessionId });
    assert.equal(r.result.lesson.explanation, lesson.explanation);
    assert.ok(r.ms < 5000, `took ${r.ms} ms`);
    return `${r.ms} ms`;
  });

  const testKey = randomUUID();
  let first;
  await step('weak answer fails and routes to reteach (testing + feedback)', async () => {
    first = await call(token, 'submitTest', {
      idempotencyKey: testKey, sessionId: session.sessionId, answer: 'Force hota hai jab cheezein move karti hain.', mcqChoices: lesson.mcqs.map(() => 3),
    });
    assert.ok(first.result, JSON.stringify(first).slice(0, 300));
    assert.equal(first.result.result.passed, false);
    assert.equal(first.result.route, 'reteach');
    assert.ok(first.result.result.evaluation.weakAreas.length > 0);
    return `score ${first.result.result.score}, ${first.ms} ms`;
  });

  await step('double submit with the same key returns the same result (idempotency)', async () => {
    const again = await call(token, 'submitTest', {
      idempotencyKey: testKey, sessionId: session.sessionId, answer: 'Force hota hai jab cheezein move karti hain.', mcqChoices: lesson.mcqs.map(() => 3),
    });
    assert.deepEqual(again.result, first.result);
    const s = await call(token, 'getSession', { sessionId: session.sessionId });
    assert.equal(s.result.concepts[0].attempts, 1);
  });

  await step('refresh/resume shows remediation state', async () => {
    const s = await call(token, 'getSession', { sessionId: session.sessionId });
    assert.equal(s.result.concepts[0].status, 'remediation');
  });

  let remediation;
  await step('remediation lesson covers the weak part', async () => {
    const r = await call(token, 'getLesson', { sessionId: session.sessionId });
    assert.equal(r.result.kind, 'remediation');
    remediation = r.result.lesson;
    return `${r.ms} ms, interest ${remediation.interestUsed} (first was ${lesson.interestUsed})`;
  });

  await step('strong answer after reteach is graded and routed', async () => {
    const answer = `${remediation.explanation} ${remediation.keyPoints.join(' ')}`;
    const r = await call(token, 'submitTest', {
      idempotencyKey: randomUUID(), sessionId: session.sessionId, answer: answer.slice(0, 3900), mcqChoices: remediation.mcqs.map(() => 0),
    });
    assert.ok(r.result, JSON.stringify(r).slice(0, 300));
    assert.ok(['nextConcept', 'topicComplete', 'reteach'].includes(r.result.route));
    assert.ok(r.result.result.evaluation.explainScore >= 60, `explain ${r.result.result.evaluation.explainScore}`);
    return `explain ${r.result.result.evaluation.explainScore}, mcq ${r.result.result.mcqScore}, route ${r.result.route}`;
  });

  await step('progress saved to account (mind map data)', async () => {
    const acc = await call(token, 'getAccount', {});
    assert.ok(acc.result.records.length >= 1);
    assert.ok(acc.result.records[0].reviewCount >= 2);
  });
} catch {
  // reported below
}

for (const [status, name, detail] of results) console.log(`${status}  ${name}${detail ? `  (${detail})` : ''}`);
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
