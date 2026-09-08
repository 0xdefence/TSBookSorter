import { describe, expect, it } from 'vitest';

import { resolveTrail, isMastered } from '@/lib/readiness';
import { MASTERY_THRESHOLD } from '@/lib/constants';

const wp = (ordinal: number, prereqs: string[] = []) => ({
  id: `w${ordinal}`,
  ordinal,
  title: `Waypoint ${ordinal}`,
  conceptIds: [`c${ordinal}`],
  prerequisiteStageIds: prereqs,
});

describe('isMastered', () => {
  it('is true exactly at the threshold', () => {
    expect(isMastered(MASTERY_THRESHOLD)).toBe(true);
  });

  it('is false just below the threshold', () => {
    expect(isMastered(MASTERY_THRESHOLD - 0.001)).toBe(false);
  });

  it('treats an absent level as unmastered rather than throwing', () => {
    expect(isMastered(undefined)).toBe(false);
  });
});

describe('resolveTrail', () => {
  it('marks a waypoint with no prerequisites as ready', () => {
    const [first] = resolveTrail([wp(0)], {}, { w0: [] });
    expect(first.readiness).toBe(1);
    expect(first.state).toBe('active');
  });

  it('locks a waypoint whose prerequisite concepts are unmastered', () => {
    const result = resolveTrail([wp(0), wp(1, ['w0'])], {}, { w0: [], w1: ['c0'] });
    expect(result[1].state).toBe('locked');
    expect(result[1].readiness).toBe(0);
    expect(result[1].missingConceptIds).toEqual(['c0']);
  });

  it('reports partial readiness as a ratio', () => {
    const result = resolveTrail(
      [wp(0), { ...wp(1, ['w0']), id: 'w1' }],
      { a: 1, b: 0 },
      { w0: [], w1: ['a', 'b', 'c'] },
    );
    expect(result[1].readiness).toBeCloseTo(1 / 3);
    expect(result[1].missingConceptIds).toEqual(['b', 'c']);
  });

  it('marks a waypoint stamped when all its own concepts are mastered', () => {
    const [first] = resolveTrail([wp(0)], { c0: 0.9 }, { w0: [] });
    expect(first.state).toBe('stamped');
  });

  it('makes exactly one ready waypoint active, the lowest unstamped ordinal', () => {
    // Both w1 and w2 are ready. Only the lower ordinal pulses.
    const result = resolveTrail(
      [wp(0), wp(1), wp(2)],
      { c0: 0.9 },
      { w0: [], w1: [], w2: [] },
    );
    expect(result.map((w) => w.state)).toEqual(['stamped', 'active', 'available']);
  });

  it('does not resurrect an active state once every waypoint is stamped', () => {
    const result = resolveTrail(
      [wp(0), wp(1)],
      { c0: 0.9, c1: 0.9 },
      { w0: [], w1: [] },
    );
    expect(result.map((w) => w.state)).toEqual(['stamped', 'stamped']);
  });

  it('treats a waypoint that teaches nothing as stamped, not permanently active', () => {
    // A stage with no concepts cannot be failed, so it cannot block the trail.
    // Returning "active" here would strand the learner on a waypoint with
    // nothing to demonstrate.
    const empty = { ...wp(0), conceptIds: [] };
    const [only] = resolveTrail([empty], {}, { w0: [] });
    expect(only.state).toBe('stamped');
  });

  it('returns waypoints in ordinal order regardless of input order', () => {
    const result = resolveTrail([wp(2), wp(0), wp(1)], {}, { w0: [], w1: [], w2: [] });
    expect(result.map((w) => w.ordinal)).toEqual([0, 1, 2]);
  });
});
