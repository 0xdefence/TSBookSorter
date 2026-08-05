import type { ResolvedWaypoint } from './readiness';

/** Geometry constants. Exported so tests assert against them, never literals. */
export const SPINE_X = 120;
export const ROW_HEIGHT = 140;
export const SPUR_X_OFFSET = 96;
export const SPUR_ROW_HEIGHT = 44;
export const TOP_PADDING = 80;

export interface LaidOutNode {
  waypointId: string;
  x: number;
  y: number;
}

export interface LaidOutSpur {
  fromWaypointId: string;
  /** The off-trail stage this detour leads to. */
  toWaypointId: string;
  x: number;
  y: number;
}

export interface LaidOutTrail {
  nodes: LaidOutNode[];
  spurs: LaidOutSpur[];
  height: number;
}

/**
 * Position a trail's waypoints and detour spurs.
 *
 * The trail is walked upward — waypoint 1 sits at the bottom and later
 * waypoints climb, like a route on a contour map. So a higher ordinal gets a
 * SMALLER y.
 *
 * Pure geometry: no React, no DOM, no database. That is what makes the spur
 * placement — the one piece of the design that cannot be eyeballed from a
 * screenshot — testable at all.
 *
 * @param waypoints        resolved waypoints, any order
 * @param offTrailPrereqs  cross-work prerequisite stage ids, keyed by the
 *                         waypoint on THIS trail that requires them
 */
export function layoutTrail(
  waypoints: ResolvedWaypoint[],
  offTrailPrereqs: Record<string, string[]>,
): LaidOutTrail {
  const ordered = [...waypoints].sort((a, b) => a.ordinal - b.ordinal);
  const lastIndex = ordered.length - 1;

  const nodes: LaidOutNode[] = ordered.map((waypoint, index) => ({
    waypointId: waypoint.id,
    x: SPINE_X,
    y: TOP_PADDING + (lastIndex - index) * ROW_HEIGHT,
  }));

  const yById = new Map(nodes.map((node) => [node.waypointId, node.y]));

  const spurs: LaidOutSpur[] = [];
  for (const waypoint of ordered) {
    const targets = offTrailPrereqs[waypoint.id] ?? [];
    targets.forEach((target, index) => {
      spurs.push({
        fromWaypointId: waypoint.id,
        toWaypointId: target,
        x: SPINE_X + SPUR_X_OFFSET,
        // Stack multiple spurs so two detours off one waypoint cannot overlap.
        y: yById.get(waypoint.id)! + index * SPUR_ROW_HEIGHT,
      });
    });
  }

  return {
    nodes,
    spurs,
    height: TOP_PADDING * 2 + lastIndex * ROW_HEIGHT,
  };
}
