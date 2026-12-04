import { FieldValue, Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { randomBytes } from 'node:crypto';
import {
  ageFromBirthYear,
  conceptKey,
  type AccountState,
  type ChildActivity,
  type ChildReport,
  type ConsentRequest,
  type GuardianLink,
  type ProgressRecord,
  type Role,
} from '../../../../shared/src/schemas/account';
import { AppError, Errors } from '../platform/errors';

// M2 (profile) + M9 (consent): the only code that touches users/{uid}, consents and conceptState.

const LINK_TTL_MS = 7 * 86_400_000;

/**
 * Append-only consent record + mirror on the user doc (PRD §5.0.4).
 * Under 18: no learning consent; instead a single-use parent link token (shown as a QR) is issued.
 */
export function consentWrites(db: Firestore, uid: string, req: ConsentRequest, now = new Date()) {
  const age = ageFromBirthYear(req.birthYear, now);
  const userRef = db.collection('users').doc(uid);
  if (age < 18) {
    const token = randomBytes(18).toString('base64url');
    const link: GuardianLink = { token, expiresAt: now.getTime() + LINK_TTL_MS };
    return {
      status: 'guardianRequired' as const,
      guardianLink: link,
      commit: (tx: Transaction) => {
        tx.set(db.collection('guardianRequests').doc(token), {
          childUid: uid, status: 'pending', createdAt: now.getTime(), expiresAt: Timestamp.fromMillis(link.expiresAt),
        });
        tx.set(userRef, { birthYear: req.birthYear, ageBand: 'minor', guardianLink: link, uiLanguage: req.language }, { merge: true });
      },
    };
  }
  const consentRef = db.collection('consents').doc();
  return {
    status: 'granted' as const,
    guardianLink: undefined,
    commit: (tx: Transaction) => {
      tx.set(consentRef, {
        subjectUid: uid, grantedByUid: uid, role: 'self', purposes: req.purposes,
        noticeVersion: req.noticeVersion, language: req.language, method: 'self', createdAt: FieldValue.serverTimestamp(),
      });
      tx.set(userRef, {
        consent: { ...req.purposes, noticeVersion: req.noticeVersion, by: 'self' },
        ageBand: '18+',
        birthYear: req.birthYear,
        uiLanguage: req.language,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    },
  };
}

export function roleWrite(db: Firestore, uid: string, role: Role) {
  const ref = db.collection('users').doc(uid);
  return (tx: Transaction) => void tx.set(ref, { role, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
}

/**
 * Parent links a child by the QR token and grants consent on the child's behalf (PRD §5.0.3).
 * Checks: parent role, token exists + pending + unexpired, parent is not the child.
 */
export async function guardianLinkWrites(
  db: Firestore,
  parentUid: string,
  token: string,
  purposes: { core: true; voice: boolean; aggregates: boolean; reminders: boolean },
  noticeVersion: string,
  now = Date.now(),
) {
  const parent = await db.collection('users').doc(parentUid).get();
  if (parent.get('role') !== 'parent') throw new AppError('permission-denied', 'errors.parentOnly');
  const reqRef = db.collection('guardianRequests').doc(token);
  const req = await reqRef.get();
  if (!req.exists || req.get('status') !== 'pending' || (req.get('expiresAt') as Timestamp).toMillis() < now) {
    throw new AppError('failed-precondition', 'errors.linkInvalid');
  }
  const childUid = req.get('childUid') as string;
  if (childUid === parentUid) throw new AppError('failed-precondition', 'errors.linkSelf');
  const child = await db.collection('users').doc(childUid).get();
  // An adult student who already consented only shares progress; their own consent is untouched.
  const alreadyConsented = child.get('consent.core') === true && child.get('ageBand') === '18+';
  const consentRef = db.collection('consents').doc();
  return {
    childUid,
    commit: (tx: Transaction) => {
      if (alreadyConsented) {
        tx.set(db.collection('users').doc(childUid), { guardianUid: parentUid, guardianLink: FieldValue.delete() }, { merge: true });
      } else {
        tx.set(consentRef, {
          subjectUid: childUid, grantedByUid: parentUid, role: 'guardian', purposes, noticeVersion,
          method: 'guardian_qr', createdAt: FieldValue.serverTimestamp(),
        });
        // Anonymous aggregates stay off for children (PRD §5.0.2).
        tx.set(db.collection('users').doc(childUid), {
          consent: { ...purposes, aggregates: false, noticeVersion, by: 'guardian' },
          guardianUid: parentUid,
          guardianLink: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      tx.set(db.collection('users').doc(parentUid), { children: FieldValue.arrayUnion(childUid) }, { merge: true });
      tx.update(reqRef, { status: 'used', usedBy: parentUid, usedAt: now });
    },
  };
}

/** Everything a parent may see about a linked child: progress, sessions and the activity log. */
export async function childReports(db: Firestore, parentUid: string): Promise<ChildReport[]> {
  const parent = await db.collection('users').doc(parentUid).get();
  if (parent.get('role') !== 'parent') throw new AppError('permission-denied', 'errors.parentOnly');
  const children = (parent.get('children') as string[] | undefined) ?? [];
  const reports = await Promise.all(children.map(async (uid): Promise<ChildReport | null> => {
    const user = db.collection('users').doc(uid);
    const [snap, records, sessions, activity] = await Promise.all([
      user.get(),
      user.collection('conceptState').limit(500).get(),
      user.collection('sessions').orderBy('updatedAt', 'desc').limit(20).get(),
      user.collection('activity').orderBy('at', 'desc').limit(50).get(),
    ]);
    if (snap.get('guardianUid') !== parentUid) return null;
    return {
      uid,
      displayName: (snap.get('profile.displayName') as string | undefined) ?? '',
      goal: (snap.get('profile.goal') as string | undefined) ?? null,
      records: records.docs.map(toRecord),
      sessions: sessions.docs.map((d) => {
        const concepts = (d.get('concepts') as Array<{ status: string }> | undefined) ?? [];
        return {
          topic: d.get('topic') as string, status: d.get('status') as string, updatedAt: d.get('updatedAt') as number,
          done: concepts.filter((c) => c.status === 'complete' || c.status === 'flagged').length, total: concepts.length,
        };
      }),
      activity: activity.docs.map((d) => d.data() as ChildActivity),
    };
  }));
  return reports.filter((x): x is ChildReport => x !== null);
}

function toRecord(d: FirebaseFirestore.QueryDocumentSnapshot): ProgressRecord {
  return {
    key: d.get('key'), topic: d.get('topic'), conceptTitle: d.get('conceptTitle'), score: d.get('score'),
    passed: d.get('passed') === true, lastReviewedAt: (d.get('lastReviewedAt') as Timestamp).toMillis(),
    reviewCount: d.get('reviewCount') ?? 1,
  };
}

export async function requireCoreConsent(db: Firestore, uid: string) {
  const snap = await db.collection('users').doc(uid).get();
  if (snap.get('consent.core') !== true) throw Errors.consentRequired();
}

/** Upserts a concept's progress; a concept stays passed once passed (a failed revision shows in the score). */
export async function progressWrite(db: Firestore, uid: string, item: Omit<ProgressRecord, 'key' | 'lastReviewedAt' | 'reviewCount'>) {
  const key = conceptKey(item.topic, item.conceptTitle);
  const ref = db.collection('users').doc(uid).collection('conceptState').doc(encodeURIComponent(key));
  const everPassed = (await ref.get()).get('passed') === true;
  return (tx: Transaction) =>
    tx.set(ref, {
      key, topic: item.topic, conceptTitle: item.conceptTitle, score: item.score,
      passed: everPassed || item.passed,
      lastReviewedAt: Timestamp.now(),
      reviewCount: FieldValue.increment(1),
    }, { merge: true });
}

export async function accountState(db: Firestore, uid: string): Promise<AccountState> {
  const user = await db.collection('users').doc(uid).get();
  const consentGranted = user.get('consent.core') === true;
  const role = (user.get('role') as Role | undefined) ?? null;
  const guardianLink = (user.get('guardianLink') as GuardianLink | undefined) ?? null;
  if (!consentGranted) return { consentGranted, noticeVersion: null, records: [], profile: null, levelOffset: 0, role, guardianLink };
  const snap = await db.collection('users').doc(uid).collection('conceptState').limit(500).get();
  const records: ProgressRecord[] = snap.docs.map(toRecord);
  return {
    consentGranted, noticeVersion: user.get('consent.noticeVersion') ?? null, records,
    profile: user.get('profile') ?? null, levelOffset: (user.get('levelOffset') as number) ?? 0, role, guardianLink: null,
  };
}

/** A consented student (any age) creates a QR link so a parent can follow their progress. */
export async function parentLinkWrites(db: Firestore, uid: string, now = Date.now()) {
  const user = await db.collection('users').doc(uid).get();
  if (user.get('role') !== 'student') throw new AppError('permission-denied', 'errors.studentOnly');
  const token = randomBytes(18).toString('base64url');
  const link: GuardianLink = { token, expiresAt: now + LINK_TTL_MS };
  return {
    link,
    guardianUid: (user.get('guardianUid') as string | undefined) ?? null,
    commit: (tx: Transaction) => {
      tx.set(db.collection('guardianRequests').doc(token), {
        childUid: uid, status: 'pending', createdAt: now, expiresAt: Timestamp.fromMillis(link.expiresAt),
      });
    },
  };
}
