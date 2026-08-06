import type { ResolvedWaypoint } from './readiness';

/**
 * The serpentine layout of the quest map.
 *
 * Offsets are fractions of a maximum amplitude, not pixels, so the CSS can
 * scale the whole snake down on a narrow screen without any node escaping the
 * column. A pixel offset would have looked correct at 402px and hung off the
 * edge at 340px.
 *
 * The sequence is irregular on purpose. A strict left/right alternation reads
 * as a zig-zag border; an uneven walk reads as a path.
 */
const AMPLITUDE = [0, 0.78, -0.71, 0.41, -1, 0.85, -0.44, 0.71, -0.78, 0.27];

export function offsetFor(index: number): number {
  return AMPLITUDE[index % AMPLITUDE.length];
}

/** What the map calls each readiness state. */
export type QuestState = 'merged' | 'current' | 'available' | 'locked';

export function questStateOf(state: ResolvedWaypoint['state']): QuestState {
  if (state === 'stamped') return 'merged';
  if (state === 'active') return 'current';
  return state;
}

export interface Chapter<T> {
  title: string;
  done: number;
  total: number;
  quests: T[];
}

/**
 * Group consecutive quests under their chapter heading.
 *
 * Consecutive, not keyed — a chapter title can legitimately repeat later in a
 * book, and collapsing those into one group would reorder the path.
 */
export function groupIntoChapters<T extends { chapterTitle: string | null; state: QuestState }>(
  quests: T[],
  fallback: string,
): Chapter<T>[] {
  const chapters: Chapter<T>[] = [];

  for (const quest of quests) {
    const title = quest.chapterTitle ?? fallback;
    const open = chapters[chapters.length - 1];

    if (!open || open.title !== title) {
      chapters.push({ title, done: 0, total: 0, quests: [] });
    }

    const current = chapters[chapters.length - 1];
    current.quests.push(quest);
    current.total += 1;
    if (quest.state === 'merged') current.done += 1;
  }

  return chapters;
}
