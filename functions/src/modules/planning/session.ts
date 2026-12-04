import type { Firestore } from 'firebase-admin/firestore';
import type { Lesson, PublicLesson } from '../../../../shared/src/schemas/learn';
import type { ConceptStatus, PlanConcept, SessionStatus, SessionView } from '../../../../shared/src/schemas/flow';
import type { McqKey } from '../flow/evaluation';
import { AppError } from '../platform/errors';

/** Server-side session state (users/{uid}/sessions/{id}). Never readable by clients directly. */
export interface ConceptDoc extends PlanConcept {
  status: ConceptStatus;
  attempts: number;
  mastery: number | null;
  selfRating: number | null;
  levelShift: number;
  lesson: PublicLesson | null;
  lessonKind: 'lesson' | 'remediation' | null;
  keys: McqKey[] | null;
  explanation: string | null;
  keyPoints: string[];
  verified: { accuracy: number; relevance: number } | null;
  weakAreas: string[];
  failedPrerequisite: string | null;
  usedInterests: string[];
  /** Wizard hints used on this concept (shared with a linked parent). */
  hintsUsed?: number;
}

export interface SessionDoc {
  topic: string;
  scope: 'single' | 'whole';
  language: string;
  status: SessionStatus;
  currentIndex: number;
  knownWeaknesses: string;
  summary: string[];
  concepts: ConceptDoc[];
  createdAt: number;
  updatedAt: number;
}

export function sessionRef(db: Firestore, uid: string, sessionId: string) {
  return db.collection('users').doc(uid).collection('sessions').doc(sessionId);
}

export async function loadSession(db: Firestore, uid: string, sessionId: string): Promise<SessionDoc> {
  const snap = await sessionRef(db, uid, sessionId).get();
  if (!snap.exists) throw new AppError('not-found', 'errors.sessionNotFound');
  return snap.data() as SessionDoc;
}

export function newConcept(c: PlanConcept): ConceptDoc {
  return {
    ...c, status: 'locked', attempts: 0, mastery: null, selfRating: null, levelShift: 0,
    lesson: null, lessonKind: null, keys: null, explanation: null, keyPoints: [], verified: null,
    weakAreas: [], failedPrerequisite: null, usedInterests: [],
  };
}

/** The only shape that leaves the server: no answer keys, no internal fields. */
export function toView(sessionId: string, s: SessionDoc): SessionView {
  return {
    sessionId,
    topic: s.topic,
    scope: s.scope,
    status: s.status,
    currentIndex: s.currentIndex,
    concepts: s.concepts.map((c) => ({
      id: c.id, title: c.title, objective: c.objective, adaptedLevel: c.adaptedLevel,
      status: c.status, attempts: c.attempts, mastery: c.mastery, selfRating: c.selfRating,
    })),
  };
}

export function toPublicLesson(l: Lesson): PublicLesson {
  return { ...l, mcqs: l.mcqs.map((m) => ({ question: m.question, options: m.options })) };
}
