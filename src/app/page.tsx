import Link from 'next/link';

import { listTrailsInProgress } from '@/db/queries/trails';

import styles from './page.module.css';

// Reads the database per request — never prerender.
export const dynamic = 'force-dynamic';

export default async function Log() {
  const trails = await listTrailsInProgress();

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <div>
          <h1>The Log</h1>
          <p className={styles.subtitle}>
            {trails.length === 1 ? '1 trail underway' : `${trails.length} trails underway`}
          </p>
        </div>
        <Link href="/library" className={styles.libraryLink}>
          Library
        </Link>
      </header>

      {trails.length === 0 ? (
        <p className={styles.empty}>
          No trails yet. Ingest a source to open one.
        </p>
      ) : (
        <ul className={styles.trails}>
          {trails.map((trail) => {
            const pct =
              trail.waypointCount === 0
                ? 0
                : Math.round((trail.stampedCount / trail.waypointCount) * 100);

            return (
              <li key={trail.workId}>
                <Link href={`/trail/${trail.workId}`} className={styles.trail}>
                  <span className={styles.head}>
                    <span className={styles.title}>{trail.title}</span>
                    <span className="data">
                      {trail.stampedCount}/{trail.waypointCount}
                    </span>
                  </span>
                  <span className={styles.authors}>{trail.authors.join(', ')}</span>

                  {/* Progress as distance, not just a fraction. The fraction
                      tells you the number; the bar tells you how far. */}
                  <span
                    className={styles.meter}
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${trail.stampedCount} of ${trail.waypointCount} waypoints stamped`}
                  >
                    <span className={styles.meterFill} style={{ width: `${pct}%` }} />
                  </span>

                  {trail.nextWaypointTitle && (
                    <span className={styles.next}>
                      <span className={styles.nextLabel}>Next</span>
                      {trail.nextWaypointTitle}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
