import type { z } from 'zod';
import type { LanguageCode } from '../../../../shared/src/languages';

// Low-level transport to Gemini, shared by M1 (generation) and M5 (judge).
// Only these two modules may depend on it (enforced by dependency-cruiser).

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface ModelRequest {
  model: string;
  system: string;
  prompt: string;
  schema: z.ZodTypeAny;
  thinkingLevel: ThinkingLevel;
  maxOutputTokens: number;
  timeoutMs: number;
}

export interface ModelResponse {
  text: string;
  usage: { inputTokens: number; outputTokens: number };
}

/** The model answered, but its JSON did not match the schema (raised by the transport). */
export class ModelOutputSchemaError extends Error {}

export interface ModelClient {
  generate(req: ModelRequest): Promise<ModelResponse>;
}

/** Record of every model call, written to `llmCalls` (PRD §11.3). */
export interface LlmCallRecord {
  requestId: string;
  module: 'M1' | 'M5';
  task: string;
  model: string;
  /** Which provider served the call (Gemini primary, Groq fallback). */
  provider?: 'gemini' | 'groq';
  promptVersion: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  schemaValid: boolean;
  retries: number;
  language: LanguageCode;
  error?: string;
}

export type CallRecorder = (record: LlmCallRecord) => Promise<void>;
