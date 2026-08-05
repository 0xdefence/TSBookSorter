import { describe, expect, it } from 'vitest';

import { layoutTrail, SPINE_X, ROW_HEIGHT, SPUR_X_OFFSET } from '@/lib/trailLayout';
import type { ResolvedWaypoint } from '@/lib/readiness';

const resolved = (ordinal: number): ResolvedWaypoint => ({
  id: `w${ordinal}`,
  ordinal,
  title: `Waypoint ${ordinal}`,
  conceptIds: [],
  prerequisiteStageIds: [],
  state: 'locked',
  readiness: 0,
  missingConceptIds: [],
});

describe('layoutTrail', () => {
  it('stacks waypoints on the spine in ordinal order', () => {
    const { nodes } = layoutTrail([resolved(0), resolved(1)], {});
    expect(nodes.map((n) => n.x)).toEqual([SPINE_X, SPINE_X]);
    // Ordinal 1 climbs above ordinal 0 (see the "highest ordinal at the top"
    // case below), so the gap is measured the other way around: w0.y - w1.y.
    expect(nodes[0].y - nodes[1].y).toBe(ROW_HEIGHT);
  });

  it('places the highest ordinal at the top', () => {
    // The trail is walked upward: waypoint 1 sits at the bottom, like a
    // route climbing a contour map.
    const { nodes } = layoutTrail([resolved(0), resolved(1)], {});
    const first = nodes.find((n) => n.waypointId === 'w0')!;
    const second = nodes.find((n) => n.waypointId === 'w1')!;
    expect(second.y).toBeLessThan(first.y);
  });

  it('emits no spurs when there are no off-trail prerequisites', () => {
    const { spurs } = layoutTrail([resolved(0), resolved(1)], {});
    expect(spurs).toEqual([]);
  });

  it('offsets a spur to the right of the spine, level with its waypoint', () => {
    const { nodes, spurs } = layoutTrail([resolved(0), resolved(1)], {
      w1: ['other-stage'],
    });
    expect(spurs).toHaveLength(1);
    expect(spurs[0].fromWaypointId).toBe('w1');
    expect(spurs[0].toWaypointId).toBe('other-stage');
    expect(spurs[0].x).toBe(SPINE_X + SPUR_X_OFFSET);
    expect(spurs[0].y).toBe(nodes.find((n) => n.waypointId === 'w1')!.y);
  });

  it('stacks multiple spurs on one waypoint so they cannot overlap', () => {
    const { spurs } = layoutTrail([resolved(0)], { w0: ['a', 'b'] });
    expect(spurs).toHaveLength(2);
    expect(spurs[0].y).not.toBe(spurs[1].y);
  });

  it('ignores off-trail prerequisites for waypoints not on this trail', () => {
    const { spurs } = layoutTrail([resolved(0)], { 'not-here': ['a'] });
    expect(spurs).toEqual([]);
  });
});
