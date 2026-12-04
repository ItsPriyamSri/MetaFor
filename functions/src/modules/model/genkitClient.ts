import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';
import { ModelOutputSchemaError, type ModelClient, type ModelRequest, type ModelResponse } from './interface';

/**
 * Production transport: Genkit + Gemini. Temperature/topP stay at the model defaults
 * (PRD §8A.4); determinism comes from schemas, thinking level and the judge.
 */
export function createGenkitClient(apiKey: string): ModelClient {
  const ai = genkit({ plugins: [googleAI({ apiKey })] });

  return {
    async generate(req: ModelRequest): Promise<ModelResponse> {
      let response;
      try {
        response = await ai.generate({
        model: googleAI.model(req.model),
        system: req.system,
        prompt: req.prompt,
        output: { format: 'json', schema: req.schema },
        config: {
          maxOutputTokens: req.maxOutputTokens,
          thinkingConfig: { thinkingLevel: req.thinkingLevel.toUpperCase() },
        },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (/schema validation failed/i.test(message)) throw new ModelOutputSchemaError(message.slice(0, 600));
        throw err;
      }
      return {
        text: response.text,
        usage: {
          inputTokens: response.usage?.inputTokens ?? 0,
          outputTokens: response.usage?.outputTokens ?? 0,
        },
      };
    },
  };
}
