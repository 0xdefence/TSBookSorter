import Link from 'next/link';

import { resolveTrail } from '@/lib/readiness';
import { groupIntoChapters, offsetFor, questStateOf } from '@/lib/quest-map';
import type { PathData } from '@/db/queries/paths';

import { QuestNode, type QuestNodeData } from './QuestNode';
import { StatStrip } from './StatStrip';
import styles from './QuestMap.module.css';

/**
 * The map: the whole path as one continuous walk.
 *
 * Quests sit on a dotted spine and swing left and right of it, so the eye
 * travels rather than scans a list. Everything is server-rendered — the map has
 * no state of its own, only the state the graph already holds.
 */
export function QuestMap({
  path,
  xp,
  streak,
}: {
  path: PathData;
  xp: number;
  streak: number;
}) {
  const resolved = resolveTrail(
    path.quests,
    path.masteryByConceptId,
    path.prerequisiteConceptIdsByStageId,
  );

  const chapterById = new Map(path.quests.map((q) => [q.id, q.chapterTitle]));
  const titleById = new Map(path.quests.map((q) => [q.id, q.title]));

  const quests: QuestNodeData[] = resolved.map((quest, index) => {
    const dependencies = (path.dependencies[quest.id] ?? [])
      .map((id) => path.dependencyLabels[id])
      .filter(Boolean);

    const blockedBy = quest.prerequisiteStageIds
      .map((id) => titleById.get(id))
      .filter((title): title is string => !!title);

    return {
      id: quest.id,
      n: index + 1,
      title: quest.title,
      chapterTitle: chapterById.get(quest.id) ?? null,
      state: questStateOf(quest.state),
      conceptCount: quest.conceptIds.length,
      offset: offsetFor(index),
      blockedBy,
      dependencies,
    };
  });

  const chapters = groupIntoChapters(quests, path.title);
  const merged = quests.filter((quest) => quest.state === 'merged').length;

  return (
    <div className={styles.map}>
      <StatStrip xp={xp} streak={streak} />

      <header className={styles.header}>
        <h1 className={styles.title}>{path.title}</h1>
        <p className={styles.subtitle}>
          {/* Not the mono `.data` class. Mono is for recorded quantities you
              scan — dates, scores, counts in a table. In a sentence it reads
              as a machine interrupting, which is the opposite of the voice
              this screen wants. */}
          <span className={styles.progress}>
            {merged} of {quests.length}
          </span>{' '}
          mastered
          <Link href="/library" className={styles.switch}>
            Switch path
          </Link>
        </p>
      </header>

      {quests.length === 0 ? (
        <p className={styles.empty}>
          This path has no quests yet. Run the pipeline over the source to open it.
        </p>
      ) : (
        <div className={styles.spine}>
          {chapters.map((chapter, chapterIndex) => (
            <section key={`${chapter.title}-${chapterIndex}`}>
              <h2 className={styles.chapter}>
                <span className={styles.chapterPill}>
                  {chapter.title}
                  <span className={styles.chapterCount}>
                    {chapter.done}/{chapter.total}
                  </span>
                </span>
              </h2>
              {chapter.quests.map((quest) => (
                <QuestNode key={quest.id} quest={quest} />
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
