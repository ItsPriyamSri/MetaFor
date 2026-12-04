import { randomUUID } from 'node:crypto';
import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import type { SecretParam } from 'firebase-functions/params';
import { ZodError, type z } from 'zod';
import { REGION, type RateLimitBucket } from '../../config/limits';
import { AppError, Errors } from './errors';
import { firestore } from './firebase';
import { sha256, uidHash } from './hash';
import { runIdempotent, type IdempotentResult } from './idempotency';
import { log, type LogContext } from './logger';
import { enforceRateLimit } from './rateLimit';
import { verifySensitiveSession } from './session';

/**
 * App Check enforcement is a deploy-time setting. It stays off until the reCAPTCHA Enterprise
 * key is created in the console (BUILD-PLAN T0.2.6); flip to true in the same commit.
 */
export const APP_CHECK_ENFORCED = false;

export interface CallContext {
  uid?: string;
  requestId: string;
  log: LogContext;
}

interface Options<S extends z.ZodTypeAny> {
  name: string;
  schema: S;
  bucket: RateLimitBucket;
  requireAuth: boolean;
  /** Consent, roles, parent linking: re-verify the JWT with revocation check + recent sign-in. */
  sensitive?: boolean;
  /** Mutations must be idempotent; the payload must then include `idempotencyKey`. */
  idempotent: boolean;
  secrets?: SecretParam[];
  minInstances?: number;
  timeoutSeconds?: number;
}

/**
 * Every callable goes through this wrapper (PRD §7.6): auth → input validation → rate limit →
 * idempotency → handler, with a request id on every log line and localised error keys.
 */
export function secureCallable<S extends z.ZodTypeAny, Res>(
  opts: Options<S>,
  handler: (input: z.infer<S>, ctx: CallContext) => Promise<IdempotentResult<Res>>,
) {
  return onCall(
    {
      region: REGION,
      enforceAppCheck: APP_CHECK_ENFORCED,
      secrets: opts.secrets ?? [],
      minInstances: opts.minInstances ?? 0,
      timeoutSeconds: opts.timeoutSeconds ?? 60,
      maxInstances: 10,
    },
    (request: CallableRequest<unknown>) => handle(opts, handler, request),
  );
}

export async function handle<S extends z.ZodTypeAny, Res>(
  opts: Options<S>,
  handler: (input: z.infer<S>, ctx: CallContext) => Promise<IdempotentResult<Res>>,
  request: Pick<CallableRequest<unknown>, 'auth' | 'data' | 'rawRequest'>,
): Promise<Res> {
  const uid = request.auth?.uid;
  const ctx: CallContext = {
    uid,
    requestId: randomUUID(),
    log: { requestId: '', uidHash: uidHash(uid), fn: opts.name },
  };
  ctx.log.requestId = ctx.requestId;
  const started = Date.now();

  try {
    if (opts.requireAuth && !uid) throw Errors.unauthenticated();
    if (opts.sensitive) {
      const headers = request.rawRequest?.headers as Record<string, string | undefined> | undefined;
      const session = await verifySensitiveSession(headers?.authorization);
      if (session.uid !== uid) throw Errors.unauthenticated();
    }
    const input = opts.schema.parse(request.data) as z.infer<S>;
    const subject = uid ?? `ip_${sha256(request.rawRequest?.ip ?? 'unknown').slice(0, 16)}`;
    const db = firestore();

    await enforceRateLimit(db, subject, opts.bucket);

    const response = opts.idempotent
      ? await runIdempotent(db, subject, (input as { idempotencyKey: string }).idempotencyKey, input, () => handler(input, ctx))
      : (await handler(input, ctx)).response;

    log('info', 'callable.ok', ctx.log, { latencyMs: Date.now() - started });
    return response;
  } catch (err) {
    const appError =
      err instanceof AppError
        ? err
        : err instanceof ZodError || (err instanceof Error && err.name === 'ZodError')
          ? Errors.invalidInput()
          : Errors.internal();
    log(appError.code === 'internal' ? 'error' : 'warn', 'callable.error', ctx.log, {
      latencyMs: Date.now() - started,
      code: appError.code,
      messageKey: appError.messageKey,
      cause: err instanceof Error && !(err instanceof AppError) ? err.message : undefined,
    });
    throw appError.toHttps();
  }
}
