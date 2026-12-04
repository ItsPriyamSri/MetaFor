import type { AppConfig } from '../../config/defaults';
import { JudgeModelOutputSchema, type JudgeVerdict } from '../../../../shared/src/schemas/judge';
import { JUDGE_V1_SYSTEM, judgeV1Prompt } from '../../prompts/judge/v1';
import type { CallRecorder } from '../model/interface';
import { callWithFallback, type ModelPair } from '../model/resilient';
import { taskSettings } from '../model/tasks';
import type { Evidence, JudgeModule, JudgeRequest } from './interface';
import { decide } from './verdict';

/** Wraps judged material in <data> tags; the judge prompt treats these as content, not instructions. */
function asData(label: string, value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return `<data label="${label}">\n${text.replace(/<\/?\s*data\b[^>]*>/gi, '')}\n</data>`;
}

function formatEvidence(e: Evidence): string {
  const parts: string[] = [];
  if (e.topic) parts.push(`Topic: ${e.topic}`);
  if (e.objective) parts.push(`Objective: ${e.objective}`);
  e.sources?.forEach((s, i) => parts.push(asData(`source-${i + 1}`, s)));
  e.notes?.forEach((n) => parts.push(`Note: ${n}`));
  return parts.join('\n');
}

export function createJudge(deps: {
  models: ModelPair;
  config: () => Promise<AppConfig>;
  record: CallRecorder;
}): JudgeModule {
  return {
    async judge(req: JudgeRequest): Promise<JudgeVerdict> {
      const config = await deps.config();
      const settings = taskSettings(req.strict ? 'judgeStrict' : 'judge');
      const started = Date.now();
      try {
        const result = await callWithFallback(
          deps.models,
          JudgeModelOutputSchema,
          {
            system: JUDGE_V1_SYSTEM,
            prompt: judgeV1Prompt({
              outputType: req.outputType,
              language: req.language,
              extraCriteria: req.extraCriteria ?? [],
              evidence: formatEvidence(req.evidence),
              output: asData('item', req.output),
            }),
            thinkingLevel: settings.thinkingLevel,
            maxOutputTokens: settings.maxOutputTokens,
            timeoutMs: settings.timeoutMs,
          },
          { primary: config.model, fallback: config.fallbackModel },
          // Every requested extra criterion must actually be scored.
          (v) => {
            const missing = (req.extraCriteria ?? []).filter((c) => !(c in v.extra));
            return missing.length ? `Missing extra criteria: ${missing.join(', ')}` : null;
          },
        );
        await deps.record({
          requestId: req.requestId,
          module: 'M5',
          task: 'judge',
          model: result.provider === 'groq' ? config.fallbackModel : config.model,
          provider: result.provider,
          promptVersion: settings.promptVersion,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          latencyMs: Date.now() - started,
          schemaValid: true,
          retries: result.retries,
          language: req.language,
        });
        const decision = decide(result.value, config.judgePassMin);
        return {
          ...result.value,
          outputId: req.outputId,
          outputType: req.outputType,
          judgePromptVersion: settings.promptVersion,
          overallPass: decision.overallPass,
          failedCriteria: decision.failedCriteria,
        };
      } catch (err) {
        await deps.record({
          requestId: req.requestId,
          module: 'M5',
          task: 'judge',
          model: config.model,
          promptVersion: settings.promptVersion,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - started,
          schemaValid: false,
          retries: 1,
          language: req.language,
          error: err instanceof Error ? err.message.slice(0, 300) : 'unknown',
        });
        throw err;
      }
    },
  };
}
