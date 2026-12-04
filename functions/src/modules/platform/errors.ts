import { HttpsError, type FunctionsErrorCode } from 'firebase-functions/v2/https';
import type { ErrorDetails } from '../../../../shared/src/schemas/common';

/**
 * Errors carry a locale key (e.g. "errors.rateLimited") instead of English text, so the React app
 * can show them in Hindi, English or Hinglish (PRD §7A.3).
 */
export class AppError extends Error {
  constructor(
    public code: FunctionsErrorCode,
    public messageKey: string,
    public retryAfterSeconds?: number,
  ) {
    super(messageKey);
  }

  toHttps(): HttpsError {
    const details: ErrorDetails = { messageKey: this.messageKey };
    if (this.retryAfterSeconds !== undefined) details.retryAfterSeconds = this.retryAfterSeconds;
    return new HttpsError(this.code, this.messageKey, details);
  }
}

export const Errors = {
  rateLimited: (retryAfterSeconds: number) => new AppError('resource-exhausted', 'errors.rateLimited', retryAfterSeconds),
  unauthenticated: () => new AppError('unauthenticated', 'errors.unauthenticated'),
  invalidInput: () => new AppError('invalid-argument', 'errors.invalidInput'),
  idempotencyMismatch: () => new AppError('failed-precondition', 'errors.idempotencyMismatch'),
  stillProcessing: () => new AppError('aborted', 'errors.stillProcessing', 2),
  consentRequired: () => new AppError('permission-denied', 'errors.consentRequired'),
  internal: () => new AppError('internal', 'errors.generic'),
};
