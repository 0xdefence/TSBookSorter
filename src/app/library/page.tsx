import Link from 'next/link';

import { listCatalogue } from '@/db/queries/trails';

import styles from './library.module.css';

export const dynamic = 'force-dynamic';

export default async function Library() {
  const entries = await listCatalogue();

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1>Library</h1>
        <Link href="/" className={styles.back}>
          The Log
        </Link>
      </header>

      <ul className={styles.entries}>
        {entries.map((entry) => (
          <li key={entry.workId} className={styles.entry}>
            {entry.hasTrail ? (
              <Link href={`/trail/${entry.workId}`} className={styles.open}>
                {entry.title}
              </Link>
            ) : (
              <span className={styles.unopened}>{entry.title}</span>
            )}
            <span className={styles.authors}>{entry.authors.join(', ')}</span>
            {!entry.hasTrail && (
              <span className={styles.note}>Not yet ingested</span>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
