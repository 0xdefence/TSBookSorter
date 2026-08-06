import 'server-only';

import { getDb } from '@/db/server';
import { DEMO_LEARNER_ID } from '@/db/learner';
import { MASTERY_THRESHOLD } from '@/lib/constants';
import {
  badgesFor,
  commitCells,
  dayKey,
  nextRank,
  rankFor,
  streakFrom,
  totalXp,
  type Badge,
  type CommitCell,
  type MasteryRow,
} from '@/lib/xp';

export interface ProfileData {
  xp: number;
  rank: string;
  nextRank: { name: string; remaining: number } | null;
  streak: number;
  mergedConcepts: number;
  totalConcepts: number;
  cells: CommitCell[];
  badges: Badge[];
}

/** Everything on the profile, derived from concept_mastery. See lib/xp.ts. */
export async function getProfile(): Promise<ProfileData> {
  const db = getDb();

  const { data: mastery, error: masteryError } = await db
    .from('concept_mastery')
    .select('concept_id, level, updated_at')
    .eq('user_id', DEMO_LEARNER_ID);
  if (masteryError) throw masteryError;

  const rows: MasteryRow[] = mastery.map((row) => ({
    conceptId: row.concept_id,
    level: row.level,
    updatedAt: row.updated_at,
  }));

  // Total concepts across every ingested path — the denominator that makes
  // "12 of 340" honest rather than "12 of the 12 you happen to have seen".
  const { count, error: countError } = await db
    .from('stage_concepts')
    .select('concept_id', { count: 'exact', head: true });
  if (countError) throw countError;

  const merged = rows.filter((row) => row.level >= MASTERY_THRESHOLD);

  // Paths touched: how many distinct works hold a merged concept. This is what
  // makes the cross-book claim visible rather than theoretical.
  const mergedIds = merged.map((row) => row.conceptId);
  let paths = 0;
  if (mergedIds.length > 0) {
    const { data: stageConcepts, error: scError } = await db
      .from('stage_concepts')
      .select('stages!inner(documents!inner(work_id))')
      .in('concept_id', mergedIds);
    if (scError) throw scError;
    paths = new Set(stageConcepts.map((row) => row.stages.documents.work_id)).size;
  }

  const today = dayKey(new Date());
  const xp = totalXp(rows);
  const streak = streakFrom(rows, today);

  return {
    xp,
    rank: rankFor(xp),
    nextRank: nextRank(xp),
    streak,
    mergedConcepts: merged.length,
    totalConcepts: count ?? 0,
    cells: commitCells(rows, today),
    badges: badgesFor({ xp, streak, merged: merged.length, paths }),
  };
}

/** The header strip on the map: streak and XP, nothing else. */
export async function getHeaderStats(): Promise<{ xp: number; streak: number }> {
  const db = getDb();

  const { data: mastery, error } = await db
    .from('concept_mastery')
    .select('concept_id, level, updated_at')
    .eq('user_id', DEMO_LEARNER_ID);
  if (error) throw error;

  const rows: MasteryRow[] = mastery.map((row) => ({
    conceptId: row.concept_id,
    level: row.level,
    updatedAt: row.updated_at,
  }));

  return { xp: totalXp(rows), streak: streakFrom(rows, dayKey(new Date())) };
}
