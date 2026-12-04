import { initializeApp } from 'firebase/app';

// Public web config — it identifies the project; access is enforced by Security Rules and App Check.
const firebaseConfig = {
  apiKey: 'AIzaSyDcF7ltXWgW3SIK20ptxMulrS17lNocQ8c',
  authDomain: 'metafor-101.firebaseapp.com',
  projectId: 'metafor-101',
  storageBucket: 'metafor-101.firebasestorage.app',
  messagingSenderId: '19529352228',
  appId: '1:19529352228:web:aa22d6e9015dce1e1c04b1',
};

export const FUNCTIONS_REGION = 'asia-south1';

export const app = initializeApp(firebaseConfig);

/** Local testing against the Firebase Emulator Suite (`VITE_USE_EMULATORS=1 npm run dev`). */
const USE_EMULATORS = import.meta.env.VITE_USE_EMULATORS === '1';
let emulatorsConnected = { auth: false, functions: false };

// SDK parts are loaded on first use so the first screen stays small on low-end phones.
export async function getFunctionsClient() {
  const { getFunctions, connectFunctionsEmulator } = await import('firebase/functions');
  const fns = getFunctions(app, FUNCTIONS_REGION);
  if (USE_EMULATORS && !emulatorsConnected.functions) {
    connectFunctionsEmulator(fns, '127.0.0.1', 5001);
    emulatorsConnected = { ...emulatorsConnected, functions: true };
  }
  return fns;
}

let authInstance: import('firebase/auth').Auth | undefined;

/**
 * Session protection (mentor feedback): the auth session lives in sessionStorage — it ends when the
 * tab closes and is never kept in long-lived storage. Popup/redirect resolver is wired explicitly.
 */
export async function getAuthClient() {
  const { initializeAuth, browserSessionPersistence, browserPopupRedirectResolver, connectAuthEmulator } = await import('firebase/auth');
  authInstance ??= initializeAuth(app, {
    persistence: browserSessionPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const auth = authInstance;
  if (USE_EMULATORS && !emulatorsConnected.auth) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    emulatorsConnected = { ...emulatorsConnected, auth: true };
  }
  return auth;
}

export async function getDb() {
  const { getFirestore } = await import('firebase/firestore');
  return getFirestore(app);
}
