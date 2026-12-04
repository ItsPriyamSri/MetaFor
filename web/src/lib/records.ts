import { useEffect, useState } from 'react';
import type { AccountState } from '@shared/schemas/account';
import { call } from './callable';

// Learner records for the mind map (Flow B, PRD §6). Stored on this device until sign-in lands
// (Phase 1), after which they move to Firestore `conceptState`.

export interface ConceptRecord {
  key: string;
  topic: string;
  conceptTitle: string;
  score: number;
  passed: boolean;
  lastReviewedAt: number;
  reviewCount: number;
}

const KEY = 'metafor.records.v1';
export const REVIEW_DUE_DAYS = 7;
export const OVERDUE_DAYS = 14;
const DAY_MS = 86_400_000;

export function loadRecords(): ConceptRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ConceptRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveResult(topic: string, conceptTitle: string, score: number, passed: boolean, now = Date.now()) {
  const records = loadRecords();
  const key = `${topic.trim().toLowerCase()}::${conceptTitle.trim().toLowerCase()}`;
  const existing = records.find((r) => r.key === key);
  if (existing) {
    Object.assign(existing, { score, passed: passed || existing.passed, lastReviewedAt: now, reviewCount: existing.reviewCount + 1 });
  } else {
    records.push({ key, topic: topic.trim(), conceptTitle, score, passed, lastReviewedAt: now, reviewCount: 1 });
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    // Storage unavailable: the mind map simply won't persist on this device.
  }
}

export type DueState = 'fresh' | 'due' | 'overdue';

/** Blink rule (PRD §6.2): due once 7 days pass without revision, overdue at 14. */
export function dueState(record: Pick<ConceptRecord, 'lastReviewedAt'>, now = Date.now()): DueState {
  const days = (now - record.lastReviewedAt) / DAY_MS;
  if (days >= OVERDUE_DAYS) return 'overdue';
  if (days >= REVIEW_DUE_DAYS) return 'due';
  return 'fresh';
}

export function daysSince(record: Pick<ConceptRecord, 'lastReviewedAt'>, now = Date.now()): number {
  return Math.floor((now - record.lastReviewedAt) / DAY_MS);
}

/** After sign-in, the account's records (Firestore) become the source of truth on this device. */
export function replaceRecords(records: ConceptRecord[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    // ignore
  }
}

/**
 * Account records (Firestore conceptState via getAccount), cached on the device for instant paint.
 * Starts with the cached copy, then refreshes from the server — progress written by submitTest
 * shows up without signing out and in again.
 */
export function useAccountRecords(): ConceptRecord[] {
  const [records, setRecords] = useState<ConceptRecord[]>(loadRecords);
  useEffect(() => {
    let cancelled = false;
    call<Record<string, never>, AccountState>('getAccount', {})
      .then((state) => {
        if (cancelled || !state.consentGranted) return;
        replaceRecords(state.records);
        setRecords(state.records);
      })
      .catch(() => {
        // Offline or transient error: keep showing the cached copy.
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return records;
}
