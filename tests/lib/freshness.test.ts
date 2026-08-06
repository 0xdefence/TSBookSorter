import { describe, expect, it } from 'vitest';

import { advancedWithin, daysSince, staleConcepts } from '@/lib/freshness';
import { resolveTrail } from '@/lib/readiness';

const NOW = new Date('2026-08-06T12:00:00Z');

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString();
}

describe('daysSince', () => {
  it('counts whole elapsed days', () => {
    expect(daysSince(daysAgo(3), NOW)).toBe(3);
  });

  it('never returns a negative age for a future timestamp', () => {
    expect(daysSince(new Date(NOW.getTime() + 86_400_000).toISOString(), NOW)).toBe(0);
  });
});

describe('staleConcepts', () => {
  it('lists mastered concepts past the threshold, oldest first', () => {
    const stale = staleConcepts(
      [
        { conceptId: 'a', level: 0.9, updatedAt: daysAgo(20) },
        { conceptId: 'b', level: 0.8, updatedAt: daysAgo(40) },
      ],
      NOW,
    );

    expect(stale.map((entry) => entry.conceptId)).toEqual(['b', 'a']);
  });

  it('ignores concepts still within the window', () => {
    expect(staleConcepts([{ conceptId: 'a', level: 0.9, updatedAt: daysAgo(3) }], NOW)).toEqual(
      [],
    );
  });

  // A concept below the threshold is unfinished, not stale. It is already on
  // the trail as work to do, and listing it here would turn "worth revisiting"
  // into a list of the learner's failures.
  it('ignores concepts that were never mastered, however old', () => {
    expect(staleConcepts([{ conceptId: 'a', level: 0.4, updatedAt: daysAgo(90) }], NOW)).toEqual(
      [],
    );
  });
});

describe('advancedWithin', () => {
  it('counts only concepts touched inside the window', () => {
    const count = advancedWithin(
      [
        { conceptId: 'a', level: 0.9, updatedAt: daysAgo(1) },
        { conceptId: 'b', level: 0.5, updatedAt: daysAgo(6) },
        { conceptId: 'c', level: 0.9, updatedAt: daysAgo(9) },
      ],
      NOW,
    );

    expect(count).toBe(2);
  });
});

// The load-bearing guarantee of the whole review feature: freshness suggests,
// it never revokes. If this ever fails, a learner returning from a break finds
// finished work locked behind them.
describe('staleness never re-locks the trail', () => {
  it('keeps a quest unlocked no matter how old its prerequisite mastery is', () => {
    const ancient = { conceptId: 'intro-concept', level: 0.9, updatedAt: daysAgo(365) };

    expect(staleConcepts([ancient], NOW)).toHaveLength(1);

    const resolved = resolveTrail(
      [
        { id: 'intro', ordinal: 1, title: 'Intro', conceptIds: ['intro-concept'], prerequisiteStageIds: [] },
        { id: 'next', ordinal: 2, title: 'Next', conceptIds: ['next-concept'], prerequisiteStageIds: ['intro'] },
      ],
      { 'intro-concept': 0.9 },
      { intro: [], next: ['intro-concept'] },
    );

    expect(resolved.find((quest) => quest.id === 'intro')?.state).toBe('stamped');
    expect(resolved.find((quest) => quest.id === 'next')?.state).toBe('active');
  });
});
