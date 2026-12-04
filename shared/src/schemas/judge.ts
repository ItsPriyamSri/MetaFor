import { z } from 'zod';
import { LanguageCodeSchema } from './common';

// LLM-as-judge verdict (PRD §7.0.4). `overallPass` is NOT part of the model output:
// it is computed in code from these fields so the model can't simply declare itself correct.

export const OUTPUT_TYPES = [
  'topicCheck',
  'plan',
  'lesson',
  'analogy',
  'flashcards',
  'test',
  'mcq',
  'evaluation',
  'remediation',
  'feedbackDiagnosis',
  'message',
] as const;
export const OutputTypeSchema = z.enum(OUTPUT_TYPES);
export type OutputType = z.infer<typeof OutputTypeSchema>;

export const IssueSchema = z.object({
  fieldPath: z.string().describe('Path of the problematic field, e.g. "keyPoints[2]"'),
  problem: z.string(),
  severity: z.enum(['critical', 'major', 'minor']),
});

export const CriterionResultSchema = z.object({
  passed: z.boolean(),
  score: z.number().int().min(0).max(100),
  reason: z.string(),
  issues: z.array(IssueSchema).default([]),
});
export type CriterionResult = z.infer<typeof CriterionResultSchema>;

/** What the judge model returns. */
export const JudgeModelOutputSchema = z.object({
  accuracy: CriterionResultSchema,
  relevance: CriterionResultSchema,
  extra: z.record(z.string(), CriterionResultSchema).default({}),
  confidence: z.number().int().min(0).max(100),
  language: LanguageCodeSchema,
});
export type JudgeModelOutput = z.infer<typeof JudgeModelOutputSchema>;

/** Stored verdict: model output + identifiers + the code-computed decision. */
export const JudgeVerdictSchema = JudgeModelOutputSchema.extend({
  outputId: z.string(),
  outputType: OutputTypeSchema,
  judgePromptVersion: z.string(),
  overallPass: z.boolean(),
  failedCriteria: z.array(z.string()),
});
export type JudgeVerdict = z.infer<typeof JudgeVerdictSchema>;
