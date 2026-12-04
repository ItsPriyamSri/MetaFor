import { z } from 'zod';
import { LanguageCodeSchema } from './common';
import type { EvaluateResponse, PublicLesson } from './learn';

// Full learning flow (flow spec §3–4, mentor round 2 modules):
// Identification → Input → Analysis → Planning → Testing → Feedback (routes back).

export const GOALS = ['exam', 'school', 'curiosity', 'career'] as const;
export const ANALOGY_STYLES = ['playByPlay', 'story', 'characterComparison', 'everyday'] as const;

/** 1. Identification — the learner profile (saved after consent). */
export const ProfileInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  displayName: z.string().trim().min(1).max(60),
  goal: z.enum(GOALS),
  interests: z.array(z.string().trim().min(2).max(40)).min(1).max(3),
  analogyStyle: z.enum(ANALOGY_STYLES),
  language: LanguageCodeSchema,
});
export type ProfileInput = z.infer<typeof ProfileInputSchema>;

export interface Profile extends Omit<ProfileInput, 'idempotencyKey'> {
  age: number;
  levelOffset: number;
}

/** 2. Input — topic and scope. */
export const StartSessionSchema = z.object({
  idempotencyKey: z.string().uuid(),
  topic: z.string().trim().min(2).max(120),
  scope: z.enum(['single', 'whole']),
});

/** LLM output: topic check + plan in one call (flow spec §7 call 1). */
export const PlanOutputSchema = z.object({
  language: LanguageCodeSchema,
  valid: z.boolean(),
  reason: z.string(),
  suggestions: z.array(z.string()).max(5),
  concepts: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        objective: z.string(),
        prerequisiteIds: z.array(z.string()),
        externalPrerequisites: z.array(z.string()),
        /** School grade the explanation targets (0 = kindergarten … 12). */
        adaptedLevel: z.number().int().min(0).max(12),
      }),
    )
    .max(8),
});
export type PlanOutput = z.infer<typeof PlanOutputSchema>;
export type PlanConcept = PlanOutput['concepts'][number];

/** 3. Analysis — self-rating 1–5 per concept + known weaknesses. */
export const SubmitRatingsSchema = z.object({
  idempotencyKey: z.string().uuid(),
  sessionId: z.string().min(1).max(64),
  ratings: z.array(z.number().int().min(1).max(5)).min(1).max(8),
  knownWeaknesses: z.string().max(500).default(''),
});

export const SessionRefSchema = z.object({ sessionId: z.string().min(1).max(64) });

/** 5. Testing — explain-back + MCQs for the current concept. */
export const SubmitTestSchema = z.object({
  idempotencyKey: z.string().uuid(),
  sessionId: z.string().min(1).max(64),
  answer: z.string().trim().min(1).max(4000),
  mcqChoices: z.array(z.number().int().min(0).max(3)).max(5),
});

export type ConceptStatus = 'locked' | 'lesson' | 'remediation' | 'complete' | 'flagged';
export type SessionStatus = 'rating' | 'learning' | 'complete';

export interface ConceptView {
  id: string;
  title: string;
  objective: string;
  adaptedLevel: number;
  status: ConceptStatus;
  attempts: number;
  mastery: number | null;
  selfRating: number | null;
}

/** What the browser sees of a session (answer keys never included). */
export interface SessionView {
  sessionId: string;
  topic: string;
  scope: 'single' | 'whole';
  status: SessionStatus;
  currentIndex: number;
  concepts: ConceptView[];
}

export type StartSessionResponse =
  | { status: 'rejected'; reason: string; suggestions: string[] }
  | { status: 'planned'; session: SessionView };

export interface LessonView {
  session: SessionView;
  lesson: PublicLesson;
  kind: 'lesson' | 'remediation';
  verified: { accuracy: number; relevance: number };
}

/** 6. Feedback — where the flow goes after a test (flow spec 4.9). */
export type Route = 'nextConcept' | 'topicComplete' | 'reteach' | 'continueFlagged';

export interface TestResult {
  session: SessionView;
  result: EvaluateResponse;
  route: Route;
  failedPrerequisite: string | null;
}

export const MAX_ATTEMPTS = 3;

/** Wizard hint during a battle (user brief): step 0 = explain-back, 1..n = MCQ n. */
export const HintRequestSchema = z.object({
  sessionId: z.string().min(1).max(64),
  step: z.number().int().min(0).max(5),
});
export const HintOutputSchema = z.object({ language: LanguageCodeSchema, hint: z.string() });
export interface HintResponse {
  hint: string;
  hintsUsed: number;
}
