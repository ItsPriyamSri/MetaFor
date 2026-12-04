import { LLM_MAX_OUTPUT_TOKENS_CAP } from '../../config/limits';
import type { ThinkingLevel } from './interface';

// Per-task model settings (PRD §7.4). New tasks are added here as each phase lands.
export interface TaskSettings {
  thinkingLevel: ThinkingLevel;
  maxOutputTokens: number;
  timeoutMs: number;
  promptVersion: string;
}

export const TASKS: Record<string, TaskSettings> = {
  judge: { thinkingLevel: 'low', maxOutputTokens: 3000, timeoutMs: 20_000, promptVersion: 'judge.v1' },
  hint: { thinkingLevel: 'low', maxOutputTokens: 1200, timeoutMs: 20_000, promptVersion: 'hint.v1' },
  plan: { thinkingLevel: 'medium', maxOutputTokens: 4000, timeoutMs: 40_000, promptVersion: 'plan.v1' },
  lesson: { thinkingLevel: 'low', maxOutputTokens: 5000, timeoutMs: 40_000, promptVersion: 'lesson.v1' },
  evaluate: { thinkingLevel: 'medium', maxOutputTokens: 4000, timeoutMs: 30_000, promptVersion: 'evaluate.v1' },
  judgeStrict: { thinkingLevel: 'high', maxOutputTokens: 4000, timeoutMs: 30_000, promptVersion: 'judge.v1' },
};

export function taskSettings(task: string): TaskSettings {
  const settings = TASKS[task];
  if (!settings) throw new Error(`Unknown LLM task: ${task}`);
  return { ...settings, maxOutputTokens: Math.min(settings.maxOutputTokens, LLM_MAX_OUTPUT_TOKENS_CAP) };
}
