import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { firestore } from '../../src/modules/platform/firebase';
import { runIdempotent } from '../../src/modules/platform/idempotency';
import { AppError } from '../../src/modules/platform/errors';
import { enforceRateLimit } from '../../src/modules/platform/rateLimit';

// Runs against the Firestore emulator (npm run test:emulator).
const db = firestore();

function counterHandler(counter: { n: number }, delayMs = 0) {
  return async () => {
    counter.n += 1;
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    const ref = db.collection('sideEffects').doc(randomUUID());
    return { response: { value: counter.n }, commit: (tx: FirebaseFirestore.Transaction) => tx.set(ref, { at: Date.now() }) };
  };
}

describe('idempotency (PRD §7B.2)', () => {
  it('TC0.6.1 same key twice sequentially → one side effect, identical responses', async () => {
    const key = randomUUID();
    const counter = { n: 0 };
    const a = await runIdempotent(db, 'u1', key, { x: 1 }, counterHandler(counter));
    const b = await runIdempotent(db, 'u1', key, { x: 1 }, counterHandler(counter));
    expect(counter.n).toBe(1);
    expect(b).toEqual(a);
  });

  it('TC0.6.2 same key concurrently → handler runs once; the loser is told to retry', async () => {
    const key = randomUUID();
    const counter = { n: 0 };
    const results = await Promise.allSettled([
      runIdempotent(db, 'u2', key, { x: 1 }, counterHandler(counter, 200)),
      runIdempotent(db, 'u2', key, { x: 1 }, counterHandler(counter, 200)),
    ]);
    expect(counter.n).toBe(1);
    // The loser either gets "still processing" or (if its transaction retried after completion) the replay.
    for (const r of results) {
      if (r.status === 'rejected') expect((r.reason as AppError).messageKey).toBe('errors.stillProcessing');
      else expect(r.value).toEqual({ value: 1 });
    }
    // The retry with the same key gets the stored response.
    const retry = await runIdempotent(db, 'u2', key, { x: 1 }, counterHandler(counter));
    expect(retry).toEqual({ value: 1 });
    expect(counter.n).toBe(1);
  });

  it('TC0.6.3 same key with a different payload is rejected', async () => {
    const key = randomUUID();
    await runIdempotent(db, 'u3', key, { x: 1 }, counterHandler({ n: 0 }));
    const err = await runIdempotent(db, 'u3', key, { x: 2 }, counterHandler({ n: 0 })).catch((e) => e);
    expect((err as AppError).messageKey).toBe('errors.idempotencyMismatch');
  });

  it('TC0.6.4 a handler that throws releases the claim so a retry runs', async () => {
    const key = randomUUID();
    const counter = { n: 0 };
    const failed = runIdempotent(db, 'u4', key, { x: 1 }, async () => {
      throw new Error('crash');
    });
    await expect(failed).rejects.toThrow('crash');
    const result = await runIdempotent(db, 'u4', key, { x: 1 }, counterHandler(counter));
    expect(result).toEqual({ value: 1 });
    expect(counter.n).toBe(1);
  });

  it('TC0.6.4b an in-progress claim older than the stale window is taken over', async () => {
    const key = randomUUID();
    const counter = { n: 0 };
    let now = 5_000_000;
    // First run claims and is "killed" mid-way: we never let it complete.
    const never = new Promise<never>(() => {});
    void runIdempotent(db, 'u5', key, { x: 1 }, () => never, () => now);
    await new Promise((r) => setTimeout(r, 300));
    now += 200_000; // past IDEMPOTENCY_STALE_MS
    const result = await runIdempotent(db, 'u5', key, { x: 1 }, counterHandler(counter), () => now);
    expect(result).toEqual({ value: 1 });
    expect(counter.n).toBe(1);
  });
});

describe('rate limit against Firestore', () => {
  it('rejects after the burst with a localised key and retryAfter', async () => {
    const subject = `rl_${randomUUID()}`;
    for (let i = 0; i < 6; i++) await enforceRateLimit(db, subject, 'submitAnswer', 0);
    const err = (await enforceRateLimit(db, subject, 'submitAnswer', 0).catch((e) => e)) as AppError;
    expect(err.messageKey).toBe('errors.rateLimited');
    expect(err.retryAfterSeconds).toBe(10);
  });
});
