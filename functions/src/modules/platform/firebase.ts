import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

let db: Firestore | undefined;

/**
 * The firebase-functions SDK creates its own *named* app to verify callable auth tokens, so
 * "any app exists" is not enough: we must check for the DEFAULT app specifically. (Checking only
 * getApps().length crashed every signed-in call in production with "default app does not exist".)
 */
export function ensureDefaultApp(): void {
  if (!getApps().some((app) => app.name === '[DEFAULT]')) initializeApp();
}

export function firestore(): Firestore {
  if (!db) {
    ensureDefaultApp();
    db = getFirestore();
  }
  return db;
}
