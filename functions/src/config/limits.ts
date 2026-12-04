// L0 hard safety limits (PRD §8A.1, §8A.5). Code constants: nothing at runtime may raise them,
// including Remote Config. Change only via a reviewed commit.

export const REGION = 'asia-south1';

export const RATE_LIMIT_CAPS = {
  // capacity = burst size, refillPerSecond = steady rate (PRD §7B.1)
  generate: { capacity: 10, refillPerSecond: 1 / 6 },
  submitAnswer: { capacity: 6, refillPerSecond: 1 / 10 },
  tts: { capacity: 10, refillPerSecond: 1 / 3 },
  stt: { capacity: 5, refillPerSecond: 1 / 10 },
  upload: { capacity: 3, refillPerSecond: 5 / 3600 },
  feedback: { capacity: 5, refillPerSecond: 1 / 30 },
  clientError: { capacity: 10, refillPerSecond: 1 / 6 },
  default: { capacity: 30, refillPerSecond: 0.5 },
} as const;
export type RateLimitBucket = keyof typeof RATE_LIMIT_CAPS;

export const DAILY_TOKEN_CAP = 1_000_000;
export const MAX_LEARNER_TEXT_CHARS = 4_000;
export const IDEMPOTENCY_TTL_HOURS = 24;
/** A claimed key older than this is treated as a crashed run and may be taken over. */
export const IDEMPOTENCY_STALE_MS = 120_000;
export const LLM_MAX_OUTPUT_TOKENS_CAP = 8_192;
