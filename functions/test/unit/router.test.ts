import { describe, expect, it } from 'vitest';
import { flatPlan, levelShiftForRating, routeAfterTest, topoOrder } from '../../src/modules/feedback/router';

describe('feedback router (module 6)', () => {
  it.each([
    [{ passed: true, attempts: 1, isLastConcept: false }, 'nextConcept'],
    [{ passed: true, attempts: 2, isLastConcept: true }, 'topicComplete'],
    [{ passed: false, attempts: 1, isLastConcept: false }, 'reteach'],
    [{ passed: false, attempts: 2, isLastConcept: true }, 'reteach'],
    [{ passed: false, attempts: 3, isLastConcept: false }, 'continueFlagged'],
    [{ passed: false, attempts: 3, isLastConcept: true }, 'topicComplete'],
  ] as const)('%j → %s', (args, route) => {
    expect(routeAfterTest(args)).toBe(route);
  });
});

describe('analysis: self-rating → starting level (flow spec 4.6)', () => {
  it('1–2 simpler, 3 as planned, 4–5 harder (never skipped)', () => {
    expect([1, 2, 3, 4, 5].map(levelShiftForRating)).toEqual([-1, -1, 0, 1, 1]);
  });
});

describe('planning: prerequisite order (G3)', () => {
  const c = (id: string, prerequisiteIds: string[] = []) => ({ id, prerequisiteIds });

  it('puts prerequisites first', () => {
    expect(topoOrder([c('b', ['a']), c('a'), c('c', ['b'])])?.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('rejects cycles, self-loops, dangling refs and duplicate ids', () => {
    expect(topoOrder([c('a', ['b']), c('b', ['a'])])).toBeNull();
    expect(topoOrder([c('a', ['a'])])).toBeNull();
    expect(topoOrder([c('a', ['zzz'])])).toBeNull();
    expect(topoOrder([c('a'), c('a')])).toBeNull();
  });

  it('flat fallback drops links but keeps order', () => {
    expect(flatPlan([c('x', ['y']), c('y')])).toEqual([c('x'), c('y')]);
  });
});
