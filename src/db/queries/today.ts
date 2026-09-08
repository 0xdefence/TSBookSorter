import 'server-only';

import { getDb } from '@/db/server';
import { DEMO_LEARNER_ID } from '@/db/learner';
import { WEEKLY_CONCEPT_GOAL } from '@/lib/constants';
import {
  advancedWithin,
  staleConcepts,
  type MasteryRecord,
} from '@/lib/freshness';
import { dayKey, streakFrom, totalXp } from '@/lib/xp';

import { currentPathId, listPaths } from './paths';

export interface ContinueCard {
  stageId: string;
  title: string;
  conceptCount: number;
  workId: string;
  pathTitle: string;
  /** Quests already mastered on this path, and how many there are. */
  mastered: number;
  total: number;
}

export interface ReviewItem {
  conceptId: string;
  name: string;
  days: number;
  /** A quest that teaches it — where "revisit" sends you. Null if orphaned. */
  stageId: string | null;
}

export interface TodayData {
  continueCard: ContinueCard | null;
  review: ReviewItem[];
  weekAdvanced: number;
  weekGoal: number;
  xp: number;
  streak: number;
}

/**
 * Everything the Today screen needs.
 *
 * Today answers "what is worth doing now", which is a different question from
 * the path map's "where am I in this book". One next step, anything gone
 * stale, and how the week is going — then out of the way.
 */
export async function getToday(): Promise<TodayData> {
  const db = getDb();

  const { data: mastery, error: masteryError } = await db
    .from('concept_mastery')
    .select('concept_id, level, updated_at')
    .eq('user_id', DEMO_LEARNER_ID);
  if (masteryError) throw masteryError;

  const records: MasteryRecord[] = mastery.map((row) => ({
    conceptId: row.concept_id,
    level: row.level,
    updatedAt: row.updated_at,
  }));

  const now = new Date();
  const paths = await listPaths();
  const workId = await currentPathId();

  const path = workId ? paths.find((candidate) => candidate.workId === workId) : undefined;

  const continueCard: ContinueCard | null =
    path && path.nextQuestId && path.nextQuestTitle
      ? {
          stageId: path.nextQuestId,
          title: path.nextQuestTitle,
          conceptCount: path.nextQuestConceptCount,
          workId: path.workId,
          pathTitle: path.title,
          mastered: path.mergedCount,
          total: path.questCount,
        }
      : null;

  const review = await resolveReview(records, now);

  return {
    continueCard,
    review,
    weekAdvanced: advancedWithin(records, now),
    weekGoal: WEEKLY_CONCEPT_GOAL,
    xp: totalXp(records),
    streak: streakFrom(records, dayKey(now)),
  };
}

/** Name the stale concepts and find somewhere to send you for each. */
async function resolveReview(
  records: MasteryRecord[],
  now: Date,
): Promise<ReviewItem[]> {
  const stale = staleConcepts(records, now).slice(0, 4);
  if (stale.length === 0) return [];

  const db = getDb();
  const ids = stale.map((candidate) => candidate.conceptId);

  const { data: concepts, error: conceptsError } = await db
    .from('concepts')
    .select('id, canonical_name')
    .in('id', ids);
  if (conceptsError) throw conceptsError;

  const { data: taughtBy, error: taughtByError } = await db
    .from('stage_concepts')
    .select('stage_id, concept_id')
    .in('concept_id', ids);
  if (taughtByError) throw taughtByError;

  const nameById = new Map(concepts.map((row) => [row.id, row.canonical_name]));

  // A concept can be taught by several quests; any of them will do as a place
  // to re-demonstrate it, so take the first.
  const stageByConcept = new Map<string, string>();
  for (const row of taughtBy) {
    if (!stageByConcept.has(row.concept_id)) {
      stageByConcept.set(row.concept_id, row.stage_id);
    }
  }

  return stale.map((candidate) => ({
    conceptId: candidate.conceptId,
    name: nameById.get(candidate.conceptId) ?? 'Untitled concept',
    days: candidate.days,
    stageId: stageByConcept.get(candidate.conceptId) ?? null,
  }));
}
