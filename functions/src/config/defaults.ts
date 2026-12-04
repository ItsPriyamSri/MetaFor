import { DAILY_TOKEN_CAP } from './limits';

// L1 global defaults (PRD §8A.2). Remote Config may override these within the L0 caps;
// this file is the fallback when Remote Config is unavailable.
export const DEFAULTS = {
  model: 'gemini-3.8-flash',
  fallbackModel: 'openai/gpt-oss-120b',
  judgePassMin: 80,
  passThreshold: 70,
  dailyTokenBudget: 300_000,
} as const;

export type AppConfig = {
  model: string;
  fallbackModel: string;
  judgePassMin: number;
  passThreshold: number;
  dailyTokenBudget: number;
};

/** Apply overrides, but never let them exceed L0 caps or leave sane ranges. */
export function resolveConfig(overrides: Partial<Record<keyof AppConfig, unknown>>): AppConfig {
  const num = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, min), max) : fallback;
  const str = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
  return {
    model: str(overrides.model, DEFAULTS.model),
    fallbackModel: str(overrides.fallbackModel, DEFAULTS.fallbackModel),
    judgePassMin: num(overrides.judgePassMin, DEFAULTS.judgePassMin, 70, 95),
    passThreshold: num(overrides.passThreshold, DEFAULTS.passThreshold, 60, 85),
    dailyTokenBudget: num(overrides.dailyTokenBudget, DEFAULTS.dailyTokenBudget, 0, DAILY_TOKEN_CAP),
  };
}
