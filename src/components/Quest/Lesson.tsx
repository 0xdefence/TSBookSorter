import Link from 'next/link';

import { MASTERY_THRESHOLD } from '@/lib/constants';
import type { QuestDetail } from '@/db/queries/quests';

import { QuestHeader } from './QuestHeader';
import styles from './Quest.module.css';

/**
 * The brief for one quest.
 *
 * The body is the concepts and the book's own words, because those are what
 * the pipeline actually produces today. When extraction ships a narrative and
 * a worked example, they slot in above the excerpt without moving anything
 * else.
 */
export function Lesson({ quest }: { quest: QuestDetail }) {
  return (
    <article className={styles.screen}>
      <QuestHeader
        backHref={`/path/${quest.workId}`}
        eyebrow={quest.chapterTitle ?? quest.pathTitle}
      />

      <div className={styles.intro}>
        <span className={`${styles.tag} ${styles.tagLesson}`}>Lesson</span>
        <h1 className={styles.title}>{quest.title}</h1>
      </div>

      <div className={styles.body}>
        {quest.concepts.length > 0 && (
          <section className={styles.section}>
            <h2 className="eyebrow">
              {quest.concepts.length === 1
                ? '1 concept to land'
                : `${quest.concepts.length} concepts to land`}
            </h2>
            <ul className={styles.concepts}>
              {quest.concepts.map((concept) => (
                <li key={concept.id} className={styles.concept}>
                  <span className={styles.conceptHead}>
                    <span className={styles.conceptName}>{concept.name}</span>
                    {concept.level >= MASTERY_THRESHOLD && (
                      <span className={styles.held}>Held</span>
                    )}
                  </span>
                  <span className={styles.conceptDefinition}>{concept.definition}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* The source text is a reference, not the lesson. It is unedited prose
            from the book and it is only the opening sections, so leading with
            it would both bury the concepts and imply you had read the chapter.
            Collapsed, and labelled with exactly how much of it this is. */}
        {quest.excerpt && (
          <details className={styles.source}>
            <summary className={styles.sourceSummary}>
              <span className="eyebrow">From the book</span>
              <span className={styles.sourceMeta}>
                {quest.totalSections > quest.excerptSections
                  ? `Extract · first ${quest.excerptSections} of ${quest.totalSections} sections`
                  : `${quest.excerptSections} section${quest.excerptSections === 1 ? '' : 's'}`}
                {quest.pageStart !== null && (
                  <span className={styles.pages}>
                    {' · p.'}
                    {quest.pageStart}
                    {quest.pageEnd !== null && quest.pageEnd !== quest.pageStart
                      ? `–${quest.pageEnd}`
                      : ''}
                  </span>
                )}
              </span>
            </summary>
            <blockquote className={styles.excerpt}>{quest.excerpt}</blockquote>
          </details>
        )}

        <aside className={styles.insight}>
          <span className={styles.insightLabel}>What counts as done</span>
          <p className={styles.insightBody}>
            Explain it in your own words, not the book&rsquo;s. Naming a concept
            does not land it — showing how it works does.
          </p>
        </aside>
      </div>

      <div className={styles.action}>
        <Link href={`/quest/${quest.stageId}/prove`} className={styles.primary}>
          Prove It →
        </Link>
      </div>
    </article>
  );
}
