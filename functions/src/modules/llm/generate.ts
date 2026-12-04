import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { AppConfig } from '../../config/defaults';
import type { JudgeVerdict } from '../../../../shared/src/schemas/judge';
import type { JudgeModule } from '../judge/interface';
import type { CallRecorder } from '../model/interface';
import { callWithFallback, type ModelPair } from '../model/resilient';
import { taskSettings } from '../model/tasks';
import { scriptMatches } from './guards';
import type { GenerateArgs, Judged, LlmModule } from './interface';

export type VerdictAction = 'served' | 'repaired' | 'rejected';

/**
 * The output failed the judge twice (original + one repair). Callers apply the fallback for their
 * output type (PRD §7.0.4); if `blocked`, a critical issue was found and nothing may be shown.
 */
export class JudgeRejectedError extends Error {
  constructor(
    public verdict: JudgeVerdict,
    public blocked: boolean,
  ) {
    super(`Judge rejected ${verdict.outputType}: ${verdict.failedCriteria.join(', ')}`);
  }
}

function repairNote(verdict: JudgeVerdict): string {
  const issues = [verdict.accuracy, verdict.relevance, ...Object.values(verdict.extra)]
    .flatMap((c) => c.issues)
    .map((i) => `- ${i.fieldPath}: ${i.problem} (${i.severity})`);
  return `A reviewer rejected your previous answer for: ${verdict.failedCriteria.join(', ')}.\n${issues.join('\n')}\nFix these problems and return corrected JSON only.`;
}

export function createLlmModule(deps: {
  models: ModelPair;
  judge: JudgeModule;
  config: () => Promise<AppConfig>;
  record: CallRecorder;
  /** Persists each verdict (`judgeVerdicts`) so "Why this?" and dashboards can show it. */
  onVerdict: (verdict: JudgeVerdict, meta: { requestId: string; attempt: number; action: VerdictAction }) => Promise<void>;
}): LlmModule {
  return {
    async generate<S extends z.ZodTypeAny>(args: GenerateArgs<S>): Promise<Judged<z.infer<S>>> {
      const config = await deps.config();
      const settings = taskSettings(args.task);
      const outputId = randomUUID();
      let prompt = args.prompt;
      let verdict: JudgeVerdict | undefined;

      for (let attempt = 1; attempt <= 2; attempt++) {
        const started = Date.now();
        let result;
        try {
          result = await callWithFallback(
            deps.models,
            args.schema,
            {
              system: args.system,
              prompt,
              thinkingLevel: settings.thinkingLevel,
              maxOutputTokens: settings.maxOutputTokens,
              timeoutMs: settings.timeoutMs,
            },
            { primary: config.model, fallback: config.fallbackModel },
            (value) => {
              const lang = (value as { language?: unknown }).language;
              if (lang !== args.language) return `"language" must be "${args.language}"`;
              if (!scriptMatches(value, args.language)) {
                return args.language === 'hi'
                  ? 'Write the learner-facing text in Hindi using Devanagari script.'
                  : 'Write the learner-facing text in Roman (Latin) script.';
              }
              return null;
            },
          );
        } catch (err) {
          await deps.record({
            requestId: args.requestId, module: 'M1', task: args.task, model: config.model,
            promptVersion: settings.promptVersion, inputTokens: 0, outputTokens: 0,
            latencyMs: Date.now() - started, schemaValid: false, retries: 1, language: args.language,
            error: err instanceof Error ? err.message.slice(0, 300) : 'unknown',
          });
          throw err;
        }
        await deps.record({
          requestId: args.requestId, module: 'M1', task: args.task,
          model: result.provider === 'groq' ? config.fallbackModel : config.model, provider: result.provider,
          promptVersion: settings.promptVersion, inputTokens: result.inputTokens, outputTokens: result.outputTokens,
          latencyMs: Date.now() - started, schemaValid: true, retries: result.retries, language: args.language,
        });

        verdict = await deps.judge.judge({
          outputType: args.outputType,
          outputId,
          output: result.value,
          evidence: args.evidence,
          language: args.language,
          extraCriteria: args.extraCriteria,
          requestId: args.requestId,
        });
        const action: VerdictAction = verdict.overallPass ? (attempt === 1 ? 'served' : 'repaired') : 'rejected';
        await deps.onVerdict(verdict, { requestId: args.requestId, attempt, action });
        if (verdict.overallPass) return { output: result.value, outputId, verdict, attempts: attempt };
        prompt = `${args.prompt}\n\n${repairNote(verdict)}`;
      }

      const final = verdict as JudgeVerdict;
      const blocked = [final.accuracy, final.relevance, ...Object.values(final.extra)].some((c) =>
        c.issues.some((i) => i.severity === 'critical'),
      );
      throw new JudgeRejectedError(final, blocked);
    },
  };
}
