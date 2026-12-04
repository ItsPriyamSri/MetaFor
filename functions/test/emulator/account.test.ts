import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { firestore } from '../../src/modules/platform/firebase';
import { accountState, consentWrites, progressWrite, requireCoreConsent } from '../../src/modules/account/account';
import type { ConsentRequest } from '../../../shared/src/schemas/account';

const db = firestore();
const consent = (birthYear: number): ConsentRequest => ({
  idempotencyKey: randomUUID(), birthYear, noticeVersion: 'v1', language: 'hi',
  purposes: { core: true, voice: false, aggregates: false, reminders: true },
});

describe('consent & progress (PRD §5.0, §7.5)', () => {
  it('under-18 needs a guardian: only a parent-link token is issued, no learning consent', async () => {
    const uid = randomUUID();
    const r = consentWrites(db, uid, consent(new Date().getUTCFullYear() - 15));
    expect(r.status).toBe('guardianRequired');
    expect(r.guardianLink?.token).toBeTruthy();
    await db.runTransaction(async (tx) => r.commit(tx));
    await expect(requireCoreConsent(db, uid)).rejects.toMatchObject({ messageKey: 'errors.consentRequired' });
  });

  it('adult consent is recorded append-only and unlocks progress', async () => {
    const uid = randomUUID();
    const r = consentWrites(db, uid, consent(1995));
    await db.runTransaction(async (tx) => r.commit!(tx));
    await requireCoreConsent(db, uid);
    const consents = await db.collection('consents').where('subjectUid', '==', uid).get();
    expect(consents.size).toBe(1);

    const save = async (score: number, passed: boolean) => {
      const c = await progressWrite(db, uid, { topic: 'Light', conceptTitle: 'Reflection', score, passed });
      await db.runTransaction(async (tx) => c(tx));
    };
    await save(85, true);
    await save(40, false); // failed revision later
    const state = await accountState(db, uid);
    expect(state.consentGranted).toBe(true);
    expect(state.records).toHaveLength(1);
    expect(state.records[0]).toMatchObject({ score: 40, passed: true, reviewCount: 2 });
  });
});
