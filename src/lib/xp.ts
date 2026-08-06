/**
 * XP, rank, streak and badges — all derived, none stored.
 *
 * There is no XP column and no attempts ledger. Every number on the profile is
 * computed from the `concept_mastery` rows the grading route writes, which
 * means the numbers cannot drift from what you actually demonstrated. You
 * cannot be shown 4,000 XP for a graph that says you know three concepts.
 *
 * The cost of that choice, stated plainly because the profile implies
 * otherwise: the primary key is (user_id, concept_id), so re-attempting a
 * concept MOVES its date rather than adding one. The commit grid therefore
 * reads "days you moved a concept forward", not "days you practised".
 */

export interface MasteryRow {
  conceptId: string;
  /** 0–1. */
  level: number;
  /** ISO timestamp from concept_mastery.updated_at. */
  updatedAt: string;
}

/** A fully-mastered concept is worth this much. Partial credit scales down. */
export const XP_PER_CONCEPT = 120;

export const RANKS = [
  { name: 'Novice', at: 0 },
  { name: 'Apprentice', at: 500 },
  { name: 'Journeyman', at: 1200 },
  { name: 'Senior Dev', at: 2500 },
  { name: 'Principal Engineer', at: 5000 },
] as const;

/** Total XP: every concept pays out in proportion to how well you hold it. */
export function totalXp(rows: MasteryRow[]): number {
  return rows.reduce((sum, row) => sum + Math.round(row.level * XP_PER_CONCEPT), 0);
}

export function rankFor(xp: number): string {
  let name = RANKS[0].name as string;
  for (const rank of RANKS) if (xp >= rank.at) name = rank.name;
  return name;
}

/** The next rank and the XP still owed, or null once you are at the top. */
export function nextRank(xp: number): { name: string; remaining: number } | null {
  const next = RANKS.find((rank) => xp < rank.at);
  return next ? { name: next.name, remaining: next.at - xp } : null;
}

/** UTC calendar day, as YYYY-MM-DD. */
export function dayKey(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  return date.toISOString().slice(0, 10);
}

function shiftDay(key: string, days: number): string {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return dayKey(date);
}

/**
 * Consecutive days of activity ending today or yesterday.
 *
 * Yesterday counts so the streak does not appear to break at midnight for
 * someone who simply has not opened the app yet today.
 */
export function streakFrom(rows: MasteryRow[], today: string): number {
  const active = new Set(rows.map((row) => dayKey(row.updatedAt)));
  if (active.size === 0) return 0;

  let cursor = active.has(today) ? today : shiftDay(today, -1);
  if (!active.has(cursor)) return 0;

  let streak = 0;
  while (active.has(cursor)) {
    streak += 1;
    cursor = shiftDay(cursor, -1);
  }
  return streak;
}

export interface CommitCell {
  day: string;
  count: number;
  /** 0–4, the index into the grid ramp. */
  level: number;
}

/**
 * The last `days` calendar days, oldest first, bucketed for the grid.
 *
 * Buckets are absolute rather than relative to your own maximum. A relative
 * scale makes one concept on a quiet day look like a heroic session, which is
 * exactly the kind of flattery that makes progress meaningless.
 */
export function commitCells(rows: MasteryRow[], today: string, days = 70): CommitCell[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = dayKey(row.updatedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const cells: CommitCell[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const day = shiftDay(today, -i);
    const count = counts.get(day) ?? 0;
    const level = count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
    cells.push({ day, count, level });
  }
  return cells;
}

export interface Badge {
  name: string;
  hint: string;
  earned: boolean;
}

export function badgesFor({
  xp,
  streak,
  merged,
  paths,
}: {
  xp: number;
  streak: number;
  merged: number;
  /** Paths with at least one merged quest — what makes cross-book credit real. */
  paths: number;
}): Badge[] {
  return [
    { name: 'First Merge', hint: 'Merge your first quest', earned: merged >= 1 },
    { name: '7-Day Streak', hint: 'Seven days running', earned: streak >= 7 },
    { name: 'Century Club', hint: 'Reach 1,000 XP', earned: xp >= 1000 },
    { name: 'Cross-Referenced', hint: 'Merge quests on two paths', earned: paths >= 2 },
    { name: 'Refactor Ready', hint: 'Reach 5,000 XP', earned: xp >= 5000 },
  ];
}
