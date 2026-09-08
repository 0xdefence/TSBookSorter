import { MASTERY_THRESHOLD } from './constants';

export type WaypointState = 'stamped' | 'active' | 'available' | 'locked';

export interface WaypointInput {
  id: string;
  ordinal: number;
  title: string;
  /** Concepts this waypoint teaches — from stage_concepts. */
  conceptIds: string[];
  /** Waypoints this one requires — from stage_prereqs. */
  prerequisiteStageIds: string[];
}

export interface ResolvedWaypoint extends WaypointInput {
  state: WaypointState;
  /** |mastered ∩ prerequisites| / |prerequisites|, or 1 when there are none. */
  readiness: number;
  missingConceptIds: string[];
}

export function isMastered(level: number | undefined): boolean {
  return level !== undefined && level >= MASTERY_THRESHOLD;
}

/**
 * Resolve every waypoint on a trail into a renderable state.
 *
 * Readiness is v0 spec §5:
 *   readiness = |mastered ∩ prerequisites| / |prerequisites|
 *
 * Exactly one waypoint per trail is 'active'. Several can be ready at once,
 * but the amber pulse means "resume here" and must be unambiguous — so the
 * lowest-ordinal unstamped ready waypoint takes it and the rest are
 * 'available'.
 *
 * @param waypoints                        the trail's stages, any order
 * @param masteryByConceptId               concept_mastery.level, keyed by concept
 * @param prerequisiteConceptIdsByStageId  the concepts each waypoint requires,
 *                                         accumulated from its prerequisite
 *                                         stages' stage_concepts
 */
export function resolveTrail(
  waypoints: WaypointInput[],
  masteryByConceptId: Record<string, number>,
  prerequisiteConceptIdsByStageId: Record<string, string[]>,
): ResolvedWaypoint[] {
  const ordered = [...waypoints].sort((a, b) => a.ordinal - b.ordinal);

  const resolved = ordered.map((waypoint) => {
    const required = prerequisiteConceptIdsByStageId[waypoint.id] ?? [];
    const missing = required.filter((id) => !isMastered(masteryByConceptId[id]));
    const readiness =
      required.length === 0 ? 1 : (required.length - missing.length) / required.length;

    // A waypoint teaching nothing is stamped, not active. There is nothing to
    // demonstrate, so leaving it active would strand the learner on it forever.
    const stamped =
      waypoint.conceptIds.length === 0 ||
      waypoint.conceptIds.every((id) => isMastered(masteryByConceptId[id]));

    return {
      ...waypoint,
      readiness,
      missingConceptIds: missing,
      state: (stamped
        ? 'stamped'
        : readiness === 1
          ? 'available'
          : 'locked') as WaypointState,
    };
  });

  const resumeAt = resolved.findIndex((w) => w.state === 'available');
  if (resumeAt !== -1) resolved[resumeAt].state = 'active';

  return resolved;
}
