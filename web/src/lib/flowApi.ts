import type { ChildReport, ConsentResponse, GuardianLink, Role } from '@shared/schemas/account';
import { NOTICE_VERSION } from '@shared/schemas/account';
import type { LanguageCode } from '@shared/languages';
import type { HintResponse, LessonView, ProfileInput, SessionView, StartSessionResponse, TestResult } from '@shared/schemas/flow';
import { call, CallableError, newIdempotencyKey } from './callable';

// Typed calls for each step of the flow. Each mutation gets one idempotency key per user action.

export const api = {
  consent: (birthYear: number, language: LanguageCode, purposes: { voice: boolean; aggregates: boolean; reminders: boolean }) =>
    call<unknown, ConsentResponse>('recordConsent', {
      idempotencyKey: newIdempotencyKey(), birthYear, noticeVersion: NOTICE_VERSION, language,
      purposes: { core: true, ...purposes },
    }),
  saveProfile: (p: Omit<ProfileInput, 'idempotencyKey'>) =>
    call<unknown, { ok: true }>('saveProfile', { idempotencyKey: newIdempotencyKey(), ...p }),
  startSession: (topic: string, scope: 'single' | 'whole') =>
    call<unknown, StartSessionResponse>('startSession', { idempotencyKey: newIdempotencyKey(), topic, scope }),
  submitRatings: (sessionId: string, ratings: number[], knownWeaknesses: string) =>
    call<unknown, { session: SessionView }>('submitRatings', { idempotencyKey: newIdempotencyKey(), sessionId, ratings, knownWeaknesses }),
  getLesson: (sessionId: string) => call<unknown, LessonView>('getLesson', { sessionId }),
  /** Pass the same key when retrying the same submission (double-tap / network retry safe). */
  submitTest: (key: string, sessionId: string, answer: string, mcqChoices: number[]) =>
    call<unknown, TestResult>('submitTest', { idempotencyKey: key, sessionId, answer, mcqChoices }),
  getSession: (sessionId: string) => call<unknown, SessionView>('getSession', { sessionId }),
  listSessions: () => call<unknown, SessionView[]>('listSessions', {}),
  setRole: (role: Role) => call<unknown, { ok: true }>('setRole', { idempotencyKey: newIdempotencyKey(), role }),
  linkChild: (token: string, purposes: { voice: boolean; reminders: boolean }) =>
    call<unknown, { ok: true; childUid: string }>('linkChild', {
      idempotencyKey: newIdempotencyKey(), token, noticeVersion: NOTICE_VERSION,
      purposes: { core: true, aggregates: false, ...purposes },
    }),
  getChildren: () => call<unknown, ChildReport[]>('getChildren', {}),
  createParentLink: () => call<unknown, { link: GuardianLink; linked: boolean }>('createParentLink', { idempotencyKey: newIdempotencyKey() }),
  getHint: (sessionId: string, step: number) => call<unknown, HintResponse>('getHint', { sessionId, step }),
};

/** Locale key for any error thrown by a call. */
export function errorKeyOf(err: unknown): string {
  if (err instanceof CallableError) {
    if (err.kind === 'rateLimited') return 'errors.rateLimited_other';
    if (err.messageKey) return err.messageKey;
    return `errors.${err.kind}`;
  }
  return 'errors.generic';
}
