import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Auth } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import type { AccountState, GuardianLink, Role } from '@shared/schemas/account';
import { getAuthClient } from './firebase';
import { call } from './callable';
import { replaceRecords } from './records';
import { setLevelOffset } from './prefs';

/**
 * Where the user is in onboarding (module 1: Identification):
 * sign-in → role → (student) consent → [under 18: waiting for a parent's QR scan] → profile → app,
 * or (parent) → parent dashboard.
 */
export type Stage = 'loading' | 'signedOut' | 'accountError' | 'role' | 'consent' | 'guardianPending' | 'profile' | 'ready' | 'parent';

interface AccountContextValue {
  stage: Stage;
  user: { uid: string; name: string; photo: string | null } | null;
  profile: AccountState['profile'];
  role: Role | null;
  guardianLink: GuardianLink | null;
  errorKey: string | null;
  /** Pick (or switch) the role; asked on every sign-in (user brief). */
  chooseRole(role: Role): Promise<void>;
  /** Back to the "Who's playing?" choice from any onboarding step. */
  backToRole(): void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

const AccountContext = createContext<AccountContextValue | null>(null);

/** Session protection: sign out after this long without any interaction. */
export const IDLE_SIGN_OUT_MS = 30 * 60_000;

function authErrorKey(err: unknown): string {
  const code = (err as { code?: string }).code ?? '';
  if (code === 'auth/unauthorized-domain') return 'account.unauthorizedDomain';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'account.cancelled';
  if (code === 'auth/popup-blocked') return 'account.popupBlocked';
  if (code === 'auth/network-request-failed') return 'errors.offline';
  return 'account.failed';
}

export function stageFor(state: AccountState, roleConfirmed = true): Stage {
  if (!state.role || !roleConfirmed) return 'role';
  if (state.role === 'parent') return 'parent';
  if (!state.consentGranted) return state.guardianLink ? 'guardianPending' : 'consent';
  return state.profile ? 'ready' : 'profile';
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>('loading');
  const [user, setUser] = useState<AccountContextValue['user']>(null);
  const [state, setState] = useState<AccountState | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // The role is confirmed once per sign-in: every sign-in starts at "Who's playing?".
  const roleConfirmed = useRef(false);
  // Auth SDK + instance loaded up front: the popup MUST open synchronously inside the click,
  // otherwise browsers treat it as an unsolicited popup and block or instantly close it.
  const authRef = useRef<{ mod: typeof import('firebase/auth'); auth: Auth } | null>(null);

  /** Ends the session on the server too (revokes refresh tokens), then locally. */
  const signOut = useCallback(async () => {
    await call('endSession', {}).catch(() => {
      // Offline: the local sign-out below still ends this device's session.
    });
    const [{ signOut: fbSignOut }, auth] = await Promise.all([import('firebase/auth'), getAuthClient()]);
    await fbSignOut(auth);
    if (Capacitor.isNativePlatform()) {
      // Also forget the native Google account so the next sign-in shows the account picker.
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      await FirebaseAuthentication.signOut().catch(() => {});
    }
    replaceRecords([]);
  }, []);

  // Server says the session is no longer valid: sign out locally and ask for a fresh sign-in.
  useEffect(() => {
    const onReauth = () => {
      setErrorKey('errors.sessionExpired');
      void signOut();
    };
    window.addEventListener('metafor:reauth', onReauth);
    return () => window.removeEventListener('metafor:reauth', onReauth);
  }, [signOut]);

  // Idle timeout: any pointer/key/scroll activity resets it.
  useEffect(() => {
    if (!user) return;
    let timer = setTimeout(() => void signOut(), IDLE_SIGN_OUT_MS);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void signOut(), IDLE_SIGN_OUT_MS);
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [user, signOut]);

  const refresh = useCallback(async () => {
    const next = await call<Record<string, never>, AccountState>('getAccount', {});
    setState(next);
    if (next.consentGranted) {
      replaceRecords(next.records);
      setLevelOffset(next.levelOffset);
    }
    setStage(stageFor(next, roleConfirmed.current));
  }, []);

  useEffect(() => {
    let unsubscribe = () => {};
    (async () => {
      const [mod, auth] = await Promise.all([import('firebase/auth'), getAuthClient()]);
      authRef.current = { mod, auth };
      // Completes a redirect sign-in (fallback path below), if one is in progress.
      if (!Capacitor.isNativePlatform()) {
        mod.getRedirectResult(auth).catch((err: unknown) => setErrorKey(authErrorKey(err)));
      }
      unsubscribe = mod.onAuthStateChanged(auth, (u) => {
        if (!u) {
          setUser(null);
          setState(null);
          setStage('signedOut');
          return;
        }
        roleConfirmed.current = false;
        setUser({ uid: u.uid, name: u.displayName ?? u.email ?? '', photo: u.photoURL });
        setStage('loading');
        // Signed in, but the account could not be loaded: stay signed in and offer a retry.
        refresh().catch(() => setStage('accountError'));
      });
    })().catch(() => setStage('signedOut'));
    return () => unsubscribe();
  }, [refresh]);

  const value: AccountContextValue = {
    stage,
    user,
    profile: state?.profile ?? null,
    role: state?.role ?? null,
    guardianLink: state?.guardianLink ?? null,
    errorKey,
    async chooseRole(role: Role) {
      if (state?.role !== role) await call('setRole', { idempotencyKey: crypto.randomUUID(), role });
      roleConfirmed.current = true;
      await refresh();
    },
    backToRole() {
      roleConfirmed.current = false;
      setStage('role');
    },
    async signIn() {
      setErrorKey(null);
      const loaded = authRef.current;
      if (!loaded) {
        setErrorKey('loading.default');
        return;
      }
      const { mod, auth } = loaded;
      if (Capacitor.isNativePlatform()) {
        // Android app: Google blocks OAuth inside WebViews, so sign in with the native Google
        // account picker and hand its ID token to the web SDK (callables keep working unchanged).
        try {
          const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
          const result = await FirebaseAuthentication.signInWithGoogle();
          const idToken = result.credential?.idToken;
          if (!idToken) throw Object.assign(new Error('no id token'), { code: 'auth/popup-closed-by-user' });
          await mod.signInWithCredential(auth, mod.GoogleAuthProvider.credential(idToken));
        } catch (err) {
          const message = String((err as { message?: string }).message ?? '');
          const code = /cancel/i.test(message) ? 'auth/popup-closed-by-user' : ((err as { code?: string }).code ?? '');
          console.warn('[auth] native sign-in failed:', code || message);
          setErrorKey(authErrorKey({ code }));
        }
        return;
      }
      const provider = new mod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        // No await before this line: keeps the browser's user-gesture so the popup stays open.
        await mod.signInWithPopup(auth, provider);
      } catch (err) {
        const code = (err as { code?: string }).code ?? '';
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          // Popups not allowed (strict blockers, in-app browsers): full-page redirect instead.
          await mod.signInWithRedirect(auth, provider);
          return;
        }
        console.warn('[auth] sign-in failed:', code);
        setErrorKey(authErrorKey(err));
      }
    },
    signOut,
    refresh,
  };

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount outside AccountProvider');
  return ctx;
}
