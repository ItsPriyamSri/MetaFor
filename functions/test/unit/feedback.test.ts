import { describe, expect, it } from 'vitest';
import { adjustLevel } from '../../../shared/src/schemas/learn';

describe('difficulty feedback adjustment (M4 → profile, PRD §8A.3)', () => {
  it('moves one step per report in the right direction', () => {
    expect(adjustLevel('tooComplex', 0)).toBe(-1);
    expect(adjustLevel('analogyUnhelpful', 0)).toBe(-1);
    expect(adjustLevel('tooSimple', 0)).toBe(1);
    expect(adjustLevel('aboutRight', 1)).toBe(1);
    expect(adjustLevel('factuallyWrong', -1)).toBe(-1);
  });

  it('is bounded to -2…+2', () => {
    expect(adjustLevel('tooComplex', -2)).toBe(-2);
    expect(adjustLevel('tooSimple', 2)).toBe(2);
  });
});

import { finalScore, markMcqs } from '../../src/modules/flow/evaluation';

describe('MCQ marking and final score (flow spec 4.8)', () => {
  const keys = [
    { question: 'q1', correctIndex: 2, distractorTags: ['forces cancel', 'bigger object pushes harder', '', 'reaction comes later'] },
    { question: 'q2', correctIndex: 0, distractorTags: ['', 'a', 'b', 'c'] },
  ];

  it('marks in code and maps wrong choices to misconceptions', () => {
    const { mcqResults, mcqScore } = markMcqs(keys, [1, 0]);
    expect(mcqScore).toBe(50);
    expect(mcqResults[0]).toMatchObject({ correct: false, misconception: 'bigger object pushes harder' });
    expect(mcqResults[1]).toMatchObject({ correct: true, misconception: '' });
  });

  it('treats unanswered questions as wrong', () => {
    expect(markMcqs(keys, []).mcqScore).toBe(0);
  });

  it('final score is 50/50 explain-back and MCQ', () => {
    expect(finalScore(80, 60)).toBe(70);
    expect(finalScore(69, 70)).toBe(70);
  });
});
