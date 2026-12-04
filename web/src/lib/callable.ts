import { getFunctionsClient } from './firebase';

export type CallableErrorKind = 'rateLimited' | 'unauthenticated' | 'offline' | 'contentRejected' | 'gradePending' | 'invalidInput' | 'generic';

export class CallableError extends Error {
  constructor(
    public kind: CallableErrorKind,
    public retryAfterSeconds?: number,
    /** Locale key sent by the server (e.g. "errors.wrongStep"). */
    public messageKey?: string,
  ) {
    super(kind);
  }
}

/** One key per user action; reuse it for every retry of that same action (PRD §7B.2). */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export async function call<Req, Res>(name: string, data: Req): Promise<Res> {
  try {
    const [{ httpsCallable }, functions] = await Promise.all([import('firebase/functions'), getFunctionsClient()]);
    const fn = httpsCallable<Req, Res>(functions, name, { timeout: 150_000 });
    const result = await fn(data);
    return result.data;
  } catch (err) {
    throw toCallableError(err);
  }
}

export function toCallableError(err: unknown): CallableError {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return new CallableError('offline');
  const e = err as { code?: string; message?: string; details?: { retryAfterSeconds?: number; messageKey?: string } };
  // The server always sends a locale key (functions/src/modules/platform/errors.ts).
  const key = e.details?.messageKey ?? (e.message?.startsWith('errors.') ? e.message : undefined);
  switch (e.code) {
    case 'functions/resource-exhausted':
      return new CallableError('rateLimited', e.details?.retryAfterSeconds ?? 10, key);
    case 'functions/unauthenticated':
      // Expired / revoked session or a sensitive action needing a fresh sign-in.
      if (key === 'errors.sessionExpired' || key === 'errors.reauthRequired') {
        window.dispatchEvent(new CustomEvent('metafor:reauth'));
      }
      return new CallableError('unauthenticated', undefined, key);
    case 'functions/invalid-argument':
      return new CallableError('invalidInput', undefined, key);
    case 'functions/failed-precondition':
      return new CallableError(key === 'errors.gradePending' ? 'gradePending' : 'contentRejected', undefined, key);
    default:
      return new CallableError('generic', undefined, key && key !== 'errors.generic' ? key : undefined);
  }
}
