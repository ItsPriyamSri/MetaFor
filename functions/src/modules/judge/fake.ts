import type { JudgeVerdict } from '../../../../shared/src/schemas/judge';
import type { JudgeModule, JudgeRequest } from './interface';

/** Test double: returns the queued pass/fail decisions in order and records every request. */
export class FakeJudge implements JudgeModule {
  readonly requests: JudgeRequest[] = [];
  private queue: Array<{ pass: boolean; critical?: boolean; reason?: string }> = [];

  enqueue(...decisions: Array<{ pass: boolean; critical?: boolean; reason?: string }>): this {
    this.queue.push(...decisions);
    return this;
  }

  async judge(req: JudgeRequest): Promise<JudgeVerdict> {
    this.requests.push(req);
    const d = this.queue.shift() ?? { pass: true };
    const issues = d.pass
      ? []
      : [{ fieldPath: 'item', problem: d.reason ?? 'wrong', severity: d.critical ? ('critical' as const) : ('major' as const) }];
    const criterion = { passed: d.pass, score: d.pass ? 95 : 40, reason: d.reason ?? (d.pass ? 'ok' : 'wrong'), issues };
    return {
      accuracy: criterion,
      relevance: { passed: true, score: 95, reason: 'ok', issues: [] },
      extra: {},
      confidence: 90,
      language: req.language,
      outputId: req.outputId,
      outputType: req.outputType,
      judgePromptVersion: 'fake',
      overallPass: d.pass,
      failedCriteria: d.pass ? [] : ['accuracy'],
    };
  }
}
