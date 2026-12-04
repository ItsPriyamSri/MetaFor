import { zodToJsonSchema } from 'zod-to-json-schema';
import type { ModelClient, ModelRequest, ModelResponse } from './interface';

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

/**
 * Fallback transport (mentor feedback round 2): Groq's OpenAI-compatible API.
 * Output is requested as JSON matching the zod schema; validatedCall re-validates it.
 */
export function createGroqClient(apiKey: string): ModelClient {
  return {
    async generate(req: ModelRequest): Promise<ModelResponse> {
      const schema = zodToJsonSchema(req.schema, { target: 'openApi3', $refStrategy: 'none' });
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: req.model,
          messages: [
            { role: 'system', content: req.system },
            { role: 'user', content: req.prompt },
          ],
          response_format: { type: 'json_schema', json_schema: { name: 'output', strict: false, schema } },
          max_completion_tokens: req.maxOutputTokens,
          reasoning_effort: req.thinkingLevel === 'high' ? 'high' : req.thinkingLevel === 'medium' ? 'medium' : 'low',
        }),
        signal: AbortSignal.timeout(req.timeoutMs),
      });
      if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const body = (await res.json()) as {
        choices: Array<{ message: { content: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      return {
        text: body.choices[0]?.message.content ?? '',
        usage: { inputTokens: body.usage?.prompt_tokens ?? 0, outputTokens: body.usage?.completion_tokens ?? 0 },
      };
    },
  };
}

/**
 * Llama Prompt Guard 2 on Groq: probability (0–1) that learner text is a prompt-injection attempt.
 * Returns null if the guard is unreachable — callers must not block learners on guard outages.
 */
export async function injectionProbability(apiKey: string, text: string): Promise<number | null> {
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'meta-llama/llama-prompt-guard-2-86m',
        messages: [{ role: 'user', content: text.slice(0, 2000) }],
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { choices: Array<{ message: { content: string } }> };
    const p = Number(body.choices[0]?.message.content);
    return Number.isFinite(p) ? p : null;
  } catch {
    return null;
  }
}
