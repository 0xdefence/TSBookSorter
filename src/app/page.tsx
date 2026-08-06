import Link from 'next/link';

import { StatStrip } from '@/components/Quest/StatStrip';
import { getToday } from '@/db/queries/today';

import styles from './today.module.css';

// Reads the database per request — never prerender.
export const dynamic = 'force-dynamic';

/**
 * Today.
 *
 * Home answers "what is worth doing now" — one next step, anything gone stale,
 * and how the week is going. The path map answers a different question, "where
 * am I in this book", and lives at /path/[workId] one tap away. Trying to make
 * one screen do both gave it two competing calls to action and made it look
 * empty whenever a path was short.
 */
export default async function Today() {
  const today = await getToday();

  const pct =
    today.weekGoal === 0
      ? 0
      : Math.min(100, Math.round((today.weekAdvanced / today.weekGoal) * 100));

  return (
    <div className={styles.today}>
      <StatStrip xp={today.xp} streak={today.streak} />

      <header className={styles.header}>
        <h1 className={styles.greeting}>Today</h1>
      </header>

      {today.continueCard ? (
        <section className={styles.section}>
          <h2 className="eyebrow">Continue</h2>
          <Link href={`/quest/${today.continueCard.stageId}`} className={styles.continue}>
            <span className={styles.continueTitle}>{today.continueCard.title}</span>
            <span className={styles.continueMeta}>
              <span className={styles.conceptCount}>
                {today.continueCard.conceptCount === 1
                  ? '1 concept'
                  : `${today.continueCard.conceptCount} concepts`}
              </span>
              <span className={styles.dot} aria-hidden />
              <span className={styles.metaPath}>{today.continueCard.pathTitle}</span>
            </span>
            <span className={styles.continueAction}>Start →</span>
          </Link>
          <Link href={`/path/${today.continueCard.workId}`} className={styles.seePath}>
            See full path
            <span className={styles.pathProgress}>
              {today.continueCard.mastered}/{today.continueCard.total}
            </span>
          </Link>
        </section>
      ) : (
        <section className={styles.section}>
          <p className={styles.empty}>
            Nothing open right now. Pick something from the library to begin.
          </p>
          <Link href="/library" className={styles.seePath}>
            Browse the library
          </Link>
        </section>
      )}

      {/* Revisiting is a suggestion, never a demand. These concepts are still
          yours — nothing has been taken away and nothing has re-locked. The
          copy has to carry that or the section reads as a punishment. */}
      {today.review.length > 0 && (
        <section className={styles.section}>
          <h2 className="eyebrow">Worth revisiting</h2>
          <ul className={styles.review}>
            {today.review.map((item) => (
              <li key={item.conceptId}>
                {item.stageId ? (
                  <Link href={`/quest/${item.stageId}/prove`} className={styles.reviewItem}>
                    <span className={styles.reviewName}>{item.name}</span>
                    <span className={styles.reviewAge}>{item.days}d</span>
                  </Link>
                ) : (
                  <span className={styles.reviewItem}>
                    <span className={styles.reviewName}>{item.name}</span>
                    <span className={styles.reviewAge}>{item.days}d</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.section}>
        <h2 className="eyebrow">This week</h2>
        <p className={styles.weekLine}>
          <span className={styles.weekCount}>
            {today.weekAdvanced} of {today.weekGoal}
          </span>{' '}
          concepts advanced
        </p>
        <span
          className={styles.meter}
          role="progressbar"
          aria-valuenow={today.weekAdvanced}
          aria-valuemin={0}
          aria-valuemax={today.weekGoal}
          aria-label={`${today.weekAdvanced} of ${today.weekGoal} concepts advanced this week`}
        >
          <span className={styles.meterFill} style={{ width: `${pct}%` }} />
        </span>
      </section>
    </div>
  );
}
