import { z } from 'zod';
import { LanguageCodeSchema } from './common';

// Core learning loop (PRD §5.7–5.9): analogy-first lesson → explain-back → evaluation → reteach.

export const LessonRequestSchema = z.object({
  topic: z.string().trim().min(2).max(120),
  interest: z.string().trim().min(2).max(60),
  analogyStyle: z.enum(['story', 'playByPlay', 'characterComparison', 'everyday']),
  age: z.number().int().min(6).max(100),
  language: LanguageCodeSchema,
  /** Present on a reteach: only these weak areas are taught, one level simpler (flow spec 4.9). */
  weakAreas: z.array(z.string().max(300)).max(5).nullish(),
  avoidInterest: z.string().max(60).nullish(),
  /** From difficulty feedback: negative = simpler, positive = harder (bounded, PRD §8A.3). */
  levelOffset: z.number().int().min(-2).max(2).default(0),
});
export type LessonRequest = z.infer<typeof LessonRequestSchema>;

export const LessonSchema = z.object({
  language: LanguageCodeSchema,
  conceptTitle: z.string(),
  explanation: z.string(),
  keyPoints: z.array(z.string()).min(3).max(5),
  analogy: z.string(),
  interestUsed: z.string(),
  analogyLimits: z.string(),
  workedExample: z.string(),
  flashcards: z.array(z.object({ front: z.string(), back: z.string() })).min(1).max(2),
  difficulty: z.number().int().min(1).max(100),
  explainPrompt: z.string(),
  mcqs: z
    .array(
      z.object({
        question: z.string(),
        options: z.array(z.string()).length(4),
        correctIndex: z.number().int().min(0).max(3),
        /** Misconception each option represents (empty string for the correct one). */
        distractorTags: z.array(z.string()).length(4),
      }),
    )
    .min(3)
    .max(5),
});
export type Lesson = z.infer<typeof LessonSchema>;

/** What the browser receives: MCQ answer keys and tags are stripped (PRD §7.5). */
export type PublicMcq = { question: string; options: string[] };
export type PublicLesson = Omit<Lesson, 'mcqs'> & { mcqs: PublicMcq[] };

export interface LessonResponse {
  lessonId: string;
  lesson: PublicLesson;
  verified: { accuracy: number; relevance: number; attempts: number };
}

export const EvaluateRequestSchema = z.object({
  topic: z.string().trim().min(2).max(120),
  language: LanguageCodeSchema,
  explanation: z.string().max(4000),
  keyPoints: z.array(z.string().max(500)).min(1).max(5),
  answer: z.string().trim().min(1).max(4000),
  lessonId: z.string().uuid(),
  mcqChoices: z.array(z.number().int().min(0).max(3)).max(5),
});
export type EvaluateRequest = z.infer<typeof EvaluateRequestSchema>;

export const EvaluationSchema = z.object({
  language: LanguageCodeSchema,
  rubricHits: z.array(z.object({ keyPoint: z.string(), hit: z.boolean(), evidence: z.string() })),
  explainScore: z.number().int().min(0).max(100),
  weakAreas: z.array(z.string()).max(5),
  /** Title of the prerequisite the gap traces back to, or "" (flow spec 4.9). */
  failedPrerequisite: z.string().default(''),
  feedbackToLearner: z.string(),
});
export type Evaluation = z.infer<typeof EvaluationSchema>;

export interface McqResult {
  question: string;
  chosen: number;
  correctIndex: number;
  correct: boolean;
  misconception: string;
}

export interface EvaluateResponse {
  evaluation: Evaluation;
  mcqResults: McqResult[];
  mcqScore: number;
  /** Final score computed in code: 0.5 × explain-back + 0.5 × MCQ (flow spec 4.8). */
  score: number;
  passed: boolean;
  passThreshold: number;
}

// Feedback module (M4, PRD §11A / mentor design spec §6): difficulty feedback adjusts the next lesson.
export const FEEDBACK_RATINGS = ['tooSimple', 'aboutRight', 'tooComplex', 'analogyUnhelpful', 'factuallyWrong'] as const;
export const FeedbackRequestSchema = z.object({
  idempotencyKey: z.string().uuid(),
  screen: z.string().max(40),
  rating: z.enum(FEEDBACK_RATINGS),
  // The Firebase SDK sends undefined as null, so optional fields accept null too.
  text: z.string().max(1000).nullish(),
  topic: z.string().max(120).nullish(),
  conceptTitle: z.string().max(200).nullish(),
  language: LanguageCodeSchema,
  currentLevelOffset: z.number().int().min(-2).max(2),
});
export type FeedbackRequest = z.infer<typeof FeedbackRequestSchema>;

export interface FeedbackResponse {
  levelOffset: number;
  changed: boolean;
}

/** Bounded adjustment computed in code (PRD §8A.3): one step per report, clamped to -2…+2. */
export function adjustLevel(rating: FeedbackRequest['rating'], current: number): number {
  const delta = rating === 'tooComplex' || rating === 'analogyUnhelpful' ? -1 : rating === 'tooSimple' ? 1 : 0;
  return Math.max(-2, Math.min(2, current + delta));
}
