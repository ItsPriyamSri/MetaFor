import type { z } from 'zod';
import { ModelOutputSchemaError, type ModelClient, type ModelRequest } from './interface';

export class InvalidModelOutputError extends Error {
  constructor(public lastProblem: string) {
    super(`Model output invalid after retry: ${lastProblem}`);
  }
}

export interface ValidatedResult<T> {
  value: T;
  inputTokens: number;
  outputTokens: number;
  retries: number;
}

/**
 * Calls the model and validates the JSON against the zod schema. On failure it retries ONCE,
 * telling the model what was wrong (flow spec §7, PRD §7.4). `extraCheck` adds rules the schema
 * can't express (e.g. the language/script check); its message is fed back the same way.
 */
export async function validatedCall<S extends z.ZodTypeAny>(
  client: ModelClient,
  schema: S,
  req: Omit<ModelRequest, 'schema'>,
  extraCheck?: (value: z.infer<S>) => string | null,
): Promise<ValidatedResult<z.infer<S>>> {
  let prompt = req.prompt;
  let inputTokens = 0;
  let outputTokens = 0;
  let lastProblem = '';

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await withTimeout(client.generate({ ...req, schema, prompt }), req.timeoutMs);
      inputTokens += res.usage.inputTokens;
      outputTokens += res.usage.outputTokens;
      const value = schema.parse(JSON.parse(res.text)) as z.infer<S>;
      const problem = extraCheck?.(value) ?? null;
      if (!problem) return { value, inputTokens, outputTokens, retries: attempt };
      lastProblem = problem;
    } catch (err) {
      // Timeouts and transport failures are not "bad output": don't retry them here.
      if (err instanceof Error && !(err instanceof SyntaxError) && !(err instanceof ModelOutputSchemaError) && err.name !== 'ZodError') throw err;
      lastProblem = err instanceof Error ? err.message.slice(0, 800) : 'unparseable output';
    }
    prompt = `${req.prompt}\n\nYour previous answer was rejected: ${lastProblem}\nReturn corrected JSON only.`;
  }
  throw new InvalidModelOutputError(lastProblem);
}

export class ModelTimeoutError extends Error {}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ModelTimeoutError(`Model call exceeded ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
