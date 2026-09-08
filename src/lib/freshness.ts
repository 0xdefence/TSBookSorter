import { MASTERY_THRESHOLD } from './constants';

/**
 * How recently you demonstrated a concept — deliberately NOT mastery.
 *
 * These are two different questions and conflating them is the trap:
 *
 *   mastery  — did you ever show you understood this?   Permanent. Unlocks.
 *   freshness — how long ago was that?                  Decays. Suggests.
 *
 * `resolveTrail` reads mastery and nothing in this file, so a concept going
 * stale can never re-lock a quest. Coming back after three weeks finds the
 * trail exactly where you left it, with a few concepts flagged as worth
 * revisiting — never with finished work closed behind you. A learning app
 * that takes progress away for being absent teaches people not to come back.
 */

export interface MasteryRecord {
  conceptId: string;
  level: number;
  /** ISO timestamp from concept_mastery.updated_at. */
  updatedAt: string;
}

/** A concept is worth revisiting once it has been this long since you showed it. */
export const STALE_AFTER_DAYS = 14;

/** Whole days between an ISO timestamp and now. */
export function daysSince(iso: string, now: Date): number {
  const then = new Date(iso).getTime();
  const elapsed = now.getTime() - then;
  return Math.max(0, Math.floor(elapsed / 86_400_000));
}

export interface StaleConcept {
  conceptId: string;
  days: number;
}

/**
 * Concepts you hold but have not shown in a while, oldest first.
 *
 * Only mastered concepts qualify. A concept you never got above the threshold
 * is not stale — it is unfinished, and it already appears on the trail as work
 * still to do. Listing it under "worth revisiting" would double-count it and
 * make the review queue a list of your failures.
 */
export function staleConcepts(
  records: MasteryRecord[],
  now: Date,
  staleAfter = STALE_AFTER_DAYS,
): StaleConcept[] {
  return records
    .filter((record) => record.level >= MASTERY_THRESHOLD)
    .map((record) => ({ conceptId: record.conceptId, days: daysSince(record.updatedAt, now) }))
    .filter((candidate) => candidate.days >= staleAfter)
    .sort((a, b) => b.days - a.days);
}

/** Concepts advanced in the last `days` days — the weekly goal's numerator. */
export function advancedWithin(
  records: MasteryRecord[],
  now: Date,
  days = 7,
): number {
  return records.filter((record) => daysSince(record.updatedAt, now) < days).length;
}
