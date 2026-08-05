/**
 * A concept counts as mastered at or above this level.
 *
 * ONE constant, deliberately. It is read by readiness (which unlocks
 * waypoints) and by stamping (which awards them). If those two drifted apart,
 * a waypoint could unlock at a standard it then refuses to stamp you at, and
 * the trail would be quietly lying about what it wants.
 *
 * The value is a guess pending real notes -- see spec §12 item 3.
 */
export const MASTERY_THRESHOLD = 0.7;
