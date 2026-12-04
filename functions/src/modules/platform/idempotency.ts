import { randomUUID } from 'node:crypto';
import { Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { IDEMPOTENCY_STALE_MS, IDEMPOTENCY_TTL_HOURS } from '../../config/limits';
import { Errors } from './errors';
import { canonicalJson, sha256 } from './hash';

/**
 * What an idempotent handler returns: the response, plus the state writes that must commit
 * atomically with the stored response (PRD §7B.2 step 3).
 */
export interface IdempotentResult<Res> {
  response: Res;
  commit?: (tx: Transaction) => void;
}

interface Record {
  status: 'in_progress' | 'completed';
  requestHash: string;
  claimId: string;
  claimedAtMs: number;
  response?: unknown;
  expiresAt: Timestamp;
}

/**
 * Runs `handler` at most once per (subject, key). Retries with the same key and payload get the
 * stored response; the same key with a different payload is rejected (PRD §7B.2).
 */
export async function runIdempotent<Req, Res>(
  db: Firestore,
  subject: string,
  key: string,
  payload: Req,
  handler: () => Promise<IdempotentResult<Res>>,
  nowMs: () => number = Date.now,
): Promise<Res> {
  const ref = db.collection('idempotency').doc(`${subject}_${key}`);
  const requestHash = sha256(canonicalJson(payload));
  const claimId = randomUUID();

  const claim = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? (snap.data() as Record) : undefined;
    if (existing) {
      if (existing.requestHash !== requestHash) throw Errors.idempotencyMismatch();
      if (existing.status === 'completed') return { replay: true as const, response: existing.response as Res };
      if (nowMs() - existing.claimedAtMs < IDEMPOTENCY_STALE_MS) throw Errors.stillProcessing();
      // Stale in-progress claim: the earlier run crashed, so this run takes over.
    }
    const record: Record = {
      status: 'in_progress',
      requestHash,
      claimId,
      claimedAtMs: nowMs(),
      expiresAt: Timestamp.fromMillis(nowMs() + IDEMPOTENCY_TTL_HOURS * 3_600_000),
    };
    tx.set(ref, record);
    return { replay: false as const };
  });
  if (claim.replay) return claim.response;

  let result: IdempotentResult<Res>;
  try {
    result = await handler();
  } catch (err) {
    // Release the claim so the client can retry with the same key.
    await ref.delete().catch(() => undefined);
    throw err;
  }

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    // Another run took over after we were considered stale: don't double-apply our writes.
    if (!snap.exists || (snap.data() as Record).claimId !== claimId) throw Errors.stillProcessing();
    result.commit?.(tx);
    tx.update(ref, { status: 'completed', response: result.response ?? null });
  });
  return result.response;
}
