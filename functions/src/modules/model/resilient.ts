import type { z } from 'zod';
import type { ModelClient, ModelRequest } from './interface';
import { validatedCall, type ValidatedResult } from './validatedCall';

export interface ModelPair {
  primary: ModelClient;
  fallback?: ModelClient;
}

export type Provider = 'gemini' | 'groq';

/**
 * Primary (Gemini) first; if it fails for ANY reason — error, timeout, rate limit or invalid output
 * after its one retry — the same request goes to the fallback (Groq). Mentor feedback round 2, §2.
 */
export async function callWithFallback<S extends z.ZodTypeAny>(
  models: ModelPair,
  schema: S,
  req: Omit<ModelRequest, 'schema' | 'model'>,
  modelNames: { primary: string; fallback: string },
  extraCheck?: (value: z.infer<S>) => string | null,
): Promise<ValidatedResult<z.infer<S>> & { provider: Provider; primaryError?: string }> {
  try {
    const r = await validatedCall(models.primary, schema, { ...req, model: modelNames.primary }, extraCheck);
    return { ...r, provider: 'gemini' };
  } catch (err) {
    if (!models.fallback) throw err;
    const primaryError = err instanceof Error ? err.message.slice(0, 200) : 'unknown';
    const r = await validatedCall(models.fallback, schema, { ...req, model: modelNames.fallback }, extraCheck);
    return { ...r, provider: 'groq', primaryError };
  }
}
