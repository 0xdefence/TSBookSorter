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

/**
 * The shortest submission the grader will accept.
 *
 * Shared by the textarea that disables its button and the route that rejects
 * the request, so the client cannot advertise a rule the server does not
 * enforce.
 */
export const MIN_ANSWER_LENGTH = 15;

/**
 * The weekly goal, counted in concepts advanced.
 *
 * Concepts, not quests or sessions — because concepts are the only unit we can
 * honestly measure. `concept_mastery` is keyed (user_id, concept_id) with no
 * attempts ledger behind it, so the app genuinely does not know how many times
 * you sat down. A goal phrased in sessions would be a number we cannot count.
 */
export const WEEKLY_CONCEPT_GOAL = 10;
