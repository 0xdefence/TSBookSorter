import Link from 'next/link';

import { listTrailsInProgress } from '@/db/queries/trails';

import styles from './page.module.css';

// Reads the database per request — never prerender. See the note above.
export const dynamic = 'force-dynamic';

export default async function Log() {
  const trails = await listTrailsInProgress();

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1>The Log</h1>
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
          {trails.map((trail) => (
            <li key={trail.workId}>
              <Link href={`/trail/${trail.workId}`} className={styles.trail}>
                <span className={styles.title}>{trail.title}</span>
                <span className={styles.authors}>{trail.authors.join(', ')}</span>
                <span className="data">
                  {trail.stampedCount}/{trail.waypointCount}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
