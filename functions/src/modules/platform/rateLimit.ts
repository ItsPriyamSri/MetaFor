import type { Firestore } from 'firebase-admin/firestore';
import { RATE_LIMIT_CAPS, type RateLimitBucket } from '../../config/limits';
import { Errors } from './errors';

export interface BucketState {
  tokens: number;
  updatedAtMs: number;
}

export interface BucketDecision {
  allowed: boolean;
  state: BucketState;
  retryAfterSeconds: number;
}

/** Pure token-bucket step (PRD §7B.1). Exported for unit tests with a fake clock (TC0.6.5). */
export function takeToken(
  previous: BucketState | undefined,
  nowMs: number,
  limit: { capacity: number; refillPerSecond: number },
): BucketDecision {
  const start = previous ?? { tokens: limit.capacity, updatedAtMs: nowMs };
  const elapsedSec = Math.max(0, (nowMs - start.updatedAtMs) / 1000);
  const tokens = Math.min(limit.capacity, start.tokens + elapsedSec * limit.refillPerSecond);
  if (tokens >= 1) {
    return { allowed: true, state: { tokens: tokens - 1, updatedAtMs: nowMs }, retryAfterSeconds: 0 };
  }
  const retryAfterSeconds = Math.max(1, Math.ceil((1 - tokens) / limit.refillPerSecond));
  return { allowed: false, state: { tokens, updatedAtMs: nowMs }, retryAfterSeconds };
}

/** Consumes one token for `subject` (uid, or hashed IP for anonymous calls); throws a localised 429 when empty. */
export async function enforceRateLimit(db: Firestore, subject: string, bucket: RateLimitBucket, nowMs = Date.now()) {
  const ref = db.collection('rateLimits').doc(`${subject}_${bucket}`);
  const decision = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const result = takeToken(snap.exists ? (snap.data() as BucketState) : undefined, nowMs, RATE_LIMIT_CAPS[bucket]);
    tx.set(ref, result.state);
    return result;
  });
  if (!decision.allowed) throw Errors.rateLimited(decision.retryAfterSeconds);
}
