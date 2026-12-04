import { MAX_ATTEMPTS, type Route } from '../../../../shared/src/schemas/flow';

/**
 * Module 6 (Feedback): decides which module the flow returns to after a test (mentor round 2 §3,
 * flow spec 4.9). Pure function — every branch is unit-tested.
 *
 * - pass, more concepts      → Planning: next concept's lesson
 * - pass, last concept       → topic complete (profile + dashboard updated)
 * - fail, attempts < cap     → Planning: remediation of the weak part only, then Testing again
 * - fail, attempts reach cap → continue with the concept flagged weak (flow spec 4.9 attempt cap)
 */
export function routeAfterTest(args: { passed: boolean; attempts: number; isLastConcept: boolean }): Route {
  if (args.passed) return args.isLastConcept ? 'topicComplete' : 'nextConcept';
  if (args.attempts >= MAX_ATTEMPTS) return args.isLastConcept ? 'topicComplete' : 'continueFlagged';
  return 'reteach';
}

/** Analysis (flow spec 4.6): self-rating sets where a concept starts; tests then override it. */
export function levelShiftForRating(rating: number): number {
  if (rating <= 2) return -1;
  if (rating >= 4) return 1;
  return 0;
}

/** Order concepts so prerequisites come first; returns null if the graph has a cycle or bad refs. */
export function topoOrder<T extends { id: string; prerequisiteIds: string[] }>(concepts: T[]): T[] | null {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  if (byId.size !== concepts.length) return null;
  for (const c of concepts) if (c.prerequisiteIds.some((p) => !byId.has(p) || p === c.id)) return null;
  const out: T[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (c: T): boolean => {
    const s = state.get(c.id);
    if (s === 'done') return true;
    if (s === 'visiting') return false;
    state.set(c.id, 'visiting');
    for (const p of c.prerequisiteIds) if (!visit(byId.get(p)!)) return false;
    state.set(c.id, 'done');
    out.push(c);
    return true;
  };
  for (const c of concepts) if (!visit(c)) return null;
  return out;
}

/** Fallback when the plan's graph is broken (G3): keep the given order, drop prerequisite links. */
export function flatPlan<T extends { prerequisiteIds: string[] }>(concepts: T[]): T[] {
  return concepts.map((c) => ({ ...c, prerequisiteIds: [] }));
}
