import { defineSecret } from 'firebase-functions/params';
import { getAppConfig } from './config/config';
import { createJudge } from './modules/judge/judge';
import type { JudgeModule } from './modules/judge/interface';
import { createLlmModule } from './modules/llm/generate';
import type { LlmModule } from './modules/llm/interface';
import { createGenkitClient } from './modules/model/genkitClient';
import { createGroqClient } from './modules/model/groqClient';
import type { ModelPair } from './modules/model/resilient';
import { recordLlmCall, recordVerdict } from './modules/platform/records';
import type { LlmCallRecord } from './modules/model/interface';

// Composition root: the only place modules are wired together.

export const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
export const GROQ_API_KEY = defineSecret('GROQ_API_KEY');
/** Every function that calls the AI layer needs both keys (primary + fallback). */
export const AI_SECRETS = [GEMINI_API_KEY, GROQ_API_KEY];

let models: ModelPair | undefined;
let judge: JudgeModule | undefined;
let llm: LlmModule | undefined;

function modelPair(): ModelPair {
  models ??= { primary: createGenkitClient(GEMINI_API_KEY.value()), fallback: createGroqClient(GROQ_API_KEY.value()) };
  return models;
}

export function judgeModule(): JudgeModule {
  judge ??= createJudge({ models: modelPair(), config: getAppConfig, record: recordAndRemember });
  return judge;
}

export function llmModule(): LlmModule {
  llm ??= createLlmModule({
    models: modelPair(),
    judge: judgeModule(),
    config: getAppConfig,
    record: recordAndRemember,
    onVerdict: recordVerdict,
  });
  return llm;
}

let provider: string | undefined;
async function recordAndRemember(r: LlmCallRecord) {
  provider = r.provider;
  await recordLlmCall(r);
}

/** Which provider served the most recent call in this instance (for the fallback demo). */
export function lastProvider(): string | undefined {
  return provider;
}

/** Dev-only judge whose Gemini model name is invalid, so every call must be served by Groq. */
export function judgeWithBrokenPrimary(): JudgeModule {
  return createJudge({
    models: modelPair(),
    config: async () => ({ ...(await getAppConfig()), model: 'model-that-does-not-exist' }),
    record: recordAndRemember,
  });
}
