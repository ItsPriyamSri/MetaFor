import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { firestore } from '../../src/modules/platform/firebase';
import { childReports, consentWrites, guardianLinkWrites, requireCoreConsent, roleWrite } from '../../src/modules/account/account';

const db = firestore();
const purposes = { core: true as const, voice: true, aggregates: true, reminders: true };
const commit = (fn: (tx: FirebaseFirestore.Transaction) => void) => db.runTransaction(async (tx) => fn(tx));

async function minorWithLink() {
  const child = randomUUID();
  const r = consentWrites(db, child, {
    idempotencyKey: randomUUID(), birthYear: new Date().getUTCFullYear() - 13, noticeVersion: 'v1', language: 'hi',
    purposes: { core: true, voice: false, aggregates: false, reminders: true },
  });
  await commit(r.commit);
  return { child, token: r.guardianLink!.token };
}

describe('parental control (QR link)', () => {
  it('a minor gets a link token and stays locked until a parent consents', async () => {
    const { child, token } = await minorWithLink();
    expect(token.length).toBeGreaterThanOrEqual(16);
    await expect(requireCoreConsent(db, child)).rejects.toMatchObject({ messageKey: 'errors.consentRequired' });
  });

  it('only a parent can use the link; it works once; child unlocked; aggregates forced off', async () => {
    const { child, token } = await minorWithLink();
    const student = randomUUID();
    await commit(roleWrite(db, student, 'student'));
    await expect(guardianLinkWrites(db, student, token, purposes, 'v1')).rejects.toMatchObject({ messageKey: 'errors.parentOnly' });

    const parent = randomUUID();
    await commit(roleWrite(db, parent, 'parent'));
    const link = await guardianLinkWrites(db, parent, token, purposes, 'v1');
    await commit(link.commit);
    await requireCoreConsent(db, child); // unlocked
    const childDoc = await db.collection('users').doc(child).get();
    expect(childDoc.get('guardianUid')).toBe(parent);
    expect(childDoc.get('consent.aggregates')).toBe(false);
    expect(childDoc.get('guardianLink')).toBeUndefined();

    await expect(guardianLinkWrites(db, parent, token, purposes, 'v1')).rejects.toMatchObject({ messageKey: 'errors.linkInvalid' });
  });

  it('a parent cannot link themselves, and reports only include their own linked children', async () => {
    const parent = randomUUID();
    await commit(roleWrite(db, parent, 'parent'));
    // A token issued for the parent's own account must be refused.
    const self = consentWrites(db, parent, {
      idempotencyKey: randomUUID(), birthYear: new Date().getUTCFullYear() - 12, noticeVersion: 'v1', language: 'en',
      purposes: { core: true, voice: false, aggregates: false, reminders: false },
    });
    await commit(self.commit);
    await commit(roleWrite(db, parent, 'parent'));
    await expect(guardianLinkWrites(db, parent, self.guardianLink!.token, purposes, 'v1')).rejects.toMatchObject({ messageKey: 'errors.linkSelf' });

    const { child, token } = await minorWithLink();
    await commit((await guardianLinkWrites(db, parent, token, purposes, 'v1')).commit);
    await db.collection('users').doc(child).collection('activity').add({ at: Date.now(), topic: 'Light', concept: 'Reflection', score: 80, passed: true, hintsUsed: 1, weakAreas: [] });
    const reports = await childReports(db, parent);
    expect(reports.map((r) => r.uid)).toEqual([child]);
    expect(reports[0]?.activity[0]).toMatchObject({ concept: 'Reflection', hintsUsed: 1 });

    const stranger = randomUUID();
    await commit(roleWrite(db, stranger, 'parent'));
    expect(await childReports(db, stranger)).toEqual([]);
  });
});
