import { dueState, loadRecords, saveResult } from './records';

const DAY = 86_400_000;

describe('7-day blink rule (TC5.1.1)', () => {
  it('is not due at 6d 23h 59m, due at exactly 7d, overdue at 14d', () => {
    expect(dueState({ lastReviewedAt: 0 }, 7 * DAY - 60_000)).toBe('fresh');
    expect(dueState({ lastReviewedAt: 0 }, 7 * DAY)).toBe('due');
    expect(dueState({ lastReviewedAt: 0 }, 14 * DAY)).toBe('overdue');
  });
});

describe('records', () => {
  beforeEach(() => localStorage.clear());

  it('a revision resets the timer and counts reviews', () => {
    saveResult('Light', 'Reflection', 50, false, 0);
    saveResult('Light', 'Reflection', 80, true, 8 * DAY);
    const [r] = loadRecords();
    expect(r).toMatchObject({ passed: true, reviewCount: 2, lastReviewedAt: 8 * DAY });
    expect(dueState(r!, 8 * DAY)).toBe('fresh');
  });
});
