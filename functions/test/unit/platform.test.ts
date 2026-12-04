import { describe, expect, it } from 'vitest';
import { resolveConfig } from '../../src/config/defaults';
import { DAILY_TOKEN_CAP } from '../../src/config/limits';
import { canonicalJson, uidHash } from '../../src/modules/platform/hash';
import { redact } from '../../src/modules/platform/logger';
import { takeToken } from '../../src/modules/platform/rateLimit';

describe('token bucket (TC0.6.5)', () => {
  const limit = { capacity: 3, refillPerSecond: 1 };

  it('allows a burst up to capacity, then rejects with retryAfter', () => {
    let state;
    for (let i = 0; i < 3; i++) {
      const d = takeToken(state, 0, limit);
      expect(d.allowed).toBe(true);
      state = d.state;
    }
    const rejected = takeToken(state, 0, limit);
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterSeconds).toBe(1);
  });

  it('refills over time but never above capacity', () => {
    const empty = { tokens: 0, updatedAtMs: 0 };
    expect(takeToken(empty, 500, limit).allowed).toBe(false);
    expect(takeToken(empty, 1000, limit).allowed).toBe(true);
    const later = takeToken(empty, 1_000_000, limit);
    expect(later.state.tokens).toBe(2); // capped at 3, minus the one just taken
  });

  it('computes retryAfter for slow buckets', () => {
    const slow = { capacity: 1, refillPerSecond: 1 / 30 };
    const d = takeToken({ tokens: 0, updatedAtMs: 0 }, 0, slow);
    expect(d.allowed).toBe(false);
    expect(d.retryAfterSeconds).toBe(30);
  });
});

describe('config clamping (TC0.6.6)', () => {
  it('cannot raise the daily token budget above the L0 cap', () => {
    expect(resolveConfig({ dailyTokenBudget: 50_000_000 }).dailyTokenBudget).toBe(DAILY_TOKEN_CAP);
  });

  it('clamps judgePassMin to its allowed range and ignores junk', () => {
    expect(resolveConfig({ judgePassMin: 10 }).judgePassMin).toBe(70);
    expect(resolveConfig({ judgePassMin: 'high' }).judgePassMin).toBe(80);
    expect(resolveConfig({ model: '  ' }).model).toBe('gemini-3.8-flash');
  });
});

describe('log redaction (TC0.5.6)', () => {
  it('removes API-key-shaped strings', () => {
    const line = 'key AIzaSyDcF7ltXWgW3SIK20ptxMulrS17lNocQ8c and sk_6b35a6bf39a9bd324c371defeeef909cfc and AQ.Ab8RN6Ifx0p2oD7UyWUWZAaSTDW';
    const out = redact(line);
    expect(out).not.toMatch(/AIza|sk_6b|AQ\.Ab8/);
    expect(out.match(/\[REDACTED\]/g)).toHaveLength(3);
  });
});

describe('hashing', () => {
  it('canonical JSON ignores key order and undefined', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 3, c: undefined }] })).toBe(canonicalJson({ a: [2, { d: 3 }], b: 1 }));
  });

  it('never exposes the raw uid', () => {
    expect(uidHash('user-123')).not.toContain('user-123');
    expect(uidHash(undefined)).toBe('anonymous');
  });
});
