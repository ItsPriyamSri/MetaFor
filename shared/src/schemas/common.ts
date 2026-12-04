import { z } from 'zod';
import { LANGUAGE_CODES } from '../languages';

export const LanguageCodeSchema = z.enum(LANGUAGE_CODES);
export const ScriptSchema = z.enum(['Deva', 'Latn']);

/** Every LLM output carries these fields (PRD §7.0.3, principle 8: multilingual in the core). */
export const OutputMetaSchema = z.object({
  language: LanguageCodeSchema,
});

/** Callable payloads that change state must carry an idempotency key (PRD §7B.2). */
export const IdempotentRequestSchema = z.object({
  idempotencyKey: z.string().uuid(),
});

/** Error details sent to the client: a locale key, never raw English text. */
export const ErrorDetailsSchema = z.object({
  messageKey: z.string(),
  retryAfterSeconds: z.number().int().nonnegative().optional(),
});
export type ErrorDetails = z.infer<typeof ErrorDetailsSchema>;
