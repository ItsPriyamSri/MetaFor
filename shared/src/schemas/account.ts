import { z } from 'zod';
import { LanguageCodeSchema } from './common';

// Consent (PRD §5.0) and account progress (conceptState, PRD §7.5).
export const NOTICE_VERSION = 'v1';

export const ConsentRequestSchema = z.object({
  idempotencyKey: z.string().uuid(),
  birthYear: z.number().int().min(1900).max(2100),
  purposes: z.object({
    core: z.literal(true),
    voice: z.boolean(),
    aggregates: z.boolean(),
    reminders: z.boolean(),
  }),
  noticeVersion: z.literal(NOTICE_VERSION),
  language: LanguageCodeSchema,
});
export type ConsentRequest = z.infer<typeof ConsentRequestSchema>;

export interface ConsentResponse {
  status: 'granted' | 'guardianRequired';
  guardianLink?: GuardianLink;
}

export const ProgressItemSchema = z.object({
  topic: z.string().trim().min(1).max(120),
  conceptTitle: z.string().trim().min(1).max(200),
  score: z.number().int().min(0).max(100),
  passed: z.boolean(),
});
export const SaveProgressSchema = ProgressItemSchema.extend({ idempotencyKey: z.string().uuid() });
export type SaveProgressRequest = z.infer<typeof SaveProgressSchema>;

export interface ProgressRecord {
  key: string;
  topic: string;
  conceptTitle: string;
  score: number;
  passed: boolean;
  lastReviewedAt: number;
  reviewCount: number;
}

export interface AccountState {
  consentGranted: boolean;
  noticeVersion: string | null;
  records: ProgressRecord[];
  /** Saved learner profile (identification), null until onboarding is finished. */
  profile: {
    displayName: string; goal: string; interests: string[]; analogyStyle: string; language: string;
  } | null;
  levelOffset: number;
  role: Role | null;
  /** Student under 18 waiting for a parent: the QR link to show. */
  guardianLink: GuardianLink | null;
}

export function ageFromBirthYear(birthYear: number, now = new Date()): number {
  return now.getUTCFullYear() - birthYear;
}

/** Stable, language-neutral key for a concept within a topic. */
export function conceptKey(topic: string, conceptTitle: string): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${norm(topic)}::${norm(conceptTitle)}`.replace(/\//g, '-').slice(0, 300);
}

// ---- Roles + parental control (user brief, 2026-10-09 afternoon) ----
export const ROLES = ['student', 'parent'] as const;
export type Role = (typeof ROLES)[number];

export const SetRoleSchema = z.object({ idempotencyKey: z.string().uuid(), role: z.enum(ROLES) });

/** Parent scans the child's QR (a link with this token) and grants consent. */
export const LinkChildSchema = z.object({
  idempotencyKey: z.string().uuid(),
  token: z.string().min(16).max(64),
  purposes: z.object({ core: z.literal(true), voice: z.boolean(), aggregates: z.boolean(), reminders: z.boolean() }),
  noticeVersion: z.literal(NOTICE_VERSION),
});

export interface GuardianLink {
  token: string;
  expiresAt: number;
}

export interface ChildActivity {
  at: number;
  topic: string;
  concept: string;
  score: number;
  passed: boolean;
  hintsUsed: number;
  weakAreas: string[];
}

export interface ChildReport {
  uid: string;
  displayName: string;
  goal: string | null;
  records: ProgressRecord[];
  sessions: Array<{ topic: string; status: string; done: number; total: number; updatedAt: number }>;
  activity: ChildActivity[];
}
