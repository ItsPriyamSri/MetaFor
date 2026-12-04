import { getAuth } from 'firebase-admin/auth';
import { AppError } from './errors';
import { firestore } from './firebase';

// Session protection (mentor feedback round 3).
//
// Every callable already receives a Firebase ID token (a JWT signed RS256 by Google's private
// keys — never present in this codebase) which the Functions runtime verifies against Google's
// public keys (signature, issuer, audience = project, expiry) before `request.auth` is set.
// For sensitive actions we additionally:
//   1. re-verify the raw token with `checkRevoked = true`, so a session revoked at sign-out (or by
//      an admin) is rejected even though its JWT is still within its 1 h lifetime;
//   2. require a recent sign-in (`auth_time`), so an old session cannot change consent or roles.

/** Sensitive actions require a sign-in within this window. */
export const RECENT_LOGIN_MS = 60 * 60_000;

export interface VerifiedSession {
  uid: string;
  authTime: number;
}

export function bearerToken(header: string | undefined): string | null {
  const match = /^Bearer\s+(.+)$/i.exec(header ?? '');
  return match?.[1] ?? null;
}

export async function verifySensitiveSession(authHeader: string | undefined, nowMs = Date.now()): Promise<VerifiedSession> {
  firestore(); // ensures the admin app is initialised
  const token = bearerToken(authHeader);
  if (!token) throw new AppError('unauthenticated', 'errors.unauthenticated');
  let decoded;
  try {
    decoded = await getAuth().verifyIdToken(token, true);
  } catch {
    // Revoked, expired, malformed or wrongly signed: all mean "sign in again".
    throw new AppError('unauthenticated', 'errors.sessionExpired');
  }
  const authTime = decoded.auth_time * 1000;
  if (nowMs - authTime > RECENT_LOGIN_MS) throw new AppError('unauthenticated', 'errors.reauthRequired');
  return { uid: decoded.uid, authTime };
}

/** Sign-out on the server: revokes every refresh token of the user, ending all sessions. */
export async function revokeSessions(uid: string): Promise<void> {
  firestore();
  await getAuth().revokeRefreshTokens(uid);
}
