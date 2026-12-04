import type { ModelClient, ModelRequest, ModelResponse } from './interface';

/**
 * Scripted model for tests: returns the queued responses in order and records every request.
 * A queued function lets a test answer based on the request (e.g. judge vs generator).
 */
export class FakeModelClient implements ModelClient {
  readonly requests: ModelRequest[] = [];
  private queue: Array<string | ((req: ModelRequest) => string) | Error> = [];

  enqueue(...items: Array<unknown | ((req: ModelRequest) => string) | Error>): this {
    for (const item of items) {
      if (typeof item === 'function' || item instanceof Error || typeof item === 'string') {
        this.queue.push(item as string | ((req: ModelRequest) => string) | Error);
      } else {
        this.queue.push(JSON.stringify(item));
      }
    }
    return this;
  }

  async generate(req: ModelRequest): Promise<ModelResponse> {
    this.requests.push(req);
    const next = this.queue.shift();
    if (next === undefined) throw new Error('FakeModelClient: no response queued');
    if (next instanceof Error) throw next;
    const text = typeof next === 'function' ? next(req) : next;
    return { text, usage: { inputTokens: 10, outputTokens: 20 } };
  }
}
