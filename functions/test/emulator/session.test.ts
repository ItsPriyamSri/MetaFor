import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { firestore } from '../../src/modules/platform/firebase';
import { bearerToken, revokeSessions, verifySensitiveSession, RECENT_LOGIN_MS } from '../../src/modules/platform/session';

// Mentor feedback round 3: session protection + login check. Runs against the Auth emulator.
firestore();
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;

async function signedInToken(uid: string): Promise<string> {
  const custom = await getAuth().createCustomToken(uid);
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return ((await res.json()) as { idToken: string }).idToken;
}

describe('session protection', () => {
  it('extracts only a Bearer token', () => {
    expect(bearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(bearerToken('Basic xyz')).toBeNull();
    expect(bearerToken(undefined)).toBeNull();
  });

  it('accepts a fresh, valid session', async () => {
    const uid = randomUUID();
    const token = await signedInToken(uid);
    const s = await verifySensitiveSession(`Bearer ${token}`);
    expect(s.uid).toBe(uid);
  });

  it('rejects a missing or tampered token', async () => {
    await expect(verifySensitiveSession(undefined)).rejects.toMatchObject({ messageKey: 'errors.unauthenticated' });
    const token = await signedInToken(randomUUID());
    const [h, p] = token.split('.');
    const forged = `${h}.${Buffer.from(JSON.stringify({ user_id: 'attacker', sub: 'attacker' })).toString('base64url')}.${p}`;
    await expect(verifySensitiveSession(`Bearer ${forged}`)).rejects.toMatchObject({ messageKey: 'errors.sessionExpired' });
  });

  it('rejects a session after server-side sign-out (refresh tokens revoked)', async () => {
    const uid = randomUUID();
    const token = await signedInToken(uid);
    await new Promise((r) => setTimeout(r, 1100)); // revocation time has 1 s resolution
    await revokeSessions(uid);
    await expect(verifySensitiveSession(`Bearer ${token}`)).rejects.toMatchObject({ messageKey: 'errors.sessionExpired' });
  });

  it('requires a recent sign-in for sensitive actions', async () => {
    const uid = randomUUID();
    const token = await signedInToken(uid);
    await expect(verifySensitiveSession(`Bearer ${token}`, Date.now() + RECENT_LOGIN_MS + 60_000))
      .rejects.toMatchObject({ messageKey: 'errors.reauthRequired' });
  });
});
