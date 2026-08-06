/**
 * Erin is single-player. There is no auth, so there is one learner.
 *
 * This constant is the entire user model. When accounts arrive it is deleted
 * and every read of it becomes a session lookup -- which is exactly one
 * grep away, by design.
 */
export const DEMO_LEARNER_ID = '00000000-0000-4000-8000-000000000001';
