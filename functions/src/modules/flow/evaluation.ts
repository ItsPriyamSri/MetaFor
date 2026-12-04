import type { Evaluation } from '../../../../shared/src/schemas/learn';

const normalize = (s: string) => s.toLowerCase().replace(/[\s.,!?;:"'()।-]+/g, ' ').trim();

/**
 * Evidence-anchored scoring, computed in code (PRD §5.9, flow spec 4.8):
 * a key point only counts if the quoted evidence really appears in the learner's answer.
 * Final score = average of verified coverage and the grader's score.
 */
export function scoreEvaluation(evaluation: Evaluation, answer: string, passThreshold: number) {
  const haystack = normalize(answer);
  const rubricHits = evaluation.rubricHits.map((h) => {
    const quote = normalize(h.evidence);
    const verified = h.hit && quote.length >= 3 && haystack.includes(quote);
    return { ...h, hit: verified, evidence: verified ? h.evidence : '' };
  });
  const total = Math.max(1, rubricHits.length);
  const coverage = (100 * rubricHits.filter((h) => h.hit).length) / total;
  const explainScore = Math.round(0.5 * coverage + 0.5 * evaluation.explainScore);
  // The grader's phrasing is learner-friendly; fall back to missed key points only if it gave none.
  const missed = rubricHits.filter((h) => !h.hit).map((h) => h.keyPoint);
  const weakAreas = (evaluation.weakAreas.length ? evaluation.weakAreas : missed).slice(0, 5);
  return {
    evaluation: { ...evaluation, rubricHits, explainScore, weakAreas },
    passed: explainScore >= passThreshold,
  };
}

export interface McqKey {
  question: string;
  correctIndex: number;
  distractorTags: string[];
}

/** MCQ marking in code (flow spec 4.8): wrong options map to the misconception they represent. */
export function markMcqs(keys: McqKey[], choices: number[]) {
  const results = keys.map((k, i) => {
    const chosen = choices[i] ?? -1;
    const correct = chosen === k.correctIndex;
    return { question: k.question, chosen, correctIndex: k.correctIndex, correct, misconception: correct ? '' : (k.distractorTags[chosen] ?? '') };
  });
  const mcqScore = keys.length ? Math.round((100 * results.filter((r) => r.correct).length) / keys.length) : 0;
  return { mcqResults: results, mcqScore };
}

/** Final score = 0.5 × explain-back + 0.5 × MCQ, both 0–100. */
export function finalScore(explainScore: number, mcqScore: number): number {
  return Math.round(0.5 * explainScore + 0.5 * mcqScore);
}
