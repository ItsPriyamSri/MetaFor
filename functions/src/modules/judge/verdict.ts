import type { CriterionResult, JudgeModelOutput } from '../../../../shared/src/schemas/judge';

export interface PassDecision {
  overallPass: boolean;
  failedCriteria: string[];
  hasCriticalIssue: boolean;
}

/**
 * The pass/fail decision is made here, in code — never taken from the model (PRD §7.0.4).
 * A criterion fails if the judge marked it failed, scored it below `passMin`, or reported a
 * critical issue, even when it claims `passed: true`.
 */
export function decide(output: JudgeModelOutput, passMin: number): PassDecision {
  const criteria: Array<[string, CriterionResult]> = [
    ['accuracy', output.accuracy],
    ['relevance', output.relevance],
    ...Object.entries(output.extra),
  ];
  const failedCriteria: string[] = [];
  let hasCriticalIssue = false;
  for (const [name, result] of criteria) {
    const critical = result.issues.some((i) => i.severity === 'critical');
    if (critical) hasCriticalIssue = true;
    if (!result.passed || result.score < passMin || critical) failedCriteria.push(name);
  }
  return { overallPass: failedCriteria.length === 0, failedCriteria, hasCriticalIssue };
}
