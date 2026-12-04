import { describe, expect, it } from 'vitest';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { ensureDefaultApp } from '../../src/modules/platform/firebase';

describe('default admin app (production regression)', () => {
  it('creates the DEFAULT app even when the functions SDK already created a named app', () => {
    // firebase-functions does this internally to verify callable auth tokens.
    initializeApp({ projectId: 'demo-metafor' }, '__FIREBASE_FUNCTIONS_SDK__');
    expect(getApps().some((a) => a.name === '[DEFAULT]')).toBe(false);
    process.env.GCLOUD_PROJECT ??= 'demo-metafor';
    ensureDefaultApp();
    expect(getApp().name).toBe('[DEFAULT]');
    ensureDefaultApp(); // idempotent
    expect(getApps().filter((a) => a.name === '[DEFAULT]')).toHaveLength(1);
  });
});
