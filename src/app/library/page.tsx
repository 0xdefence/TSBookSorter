import Link from 'next/link';

import { listCatalogue, listPaths } from '@/db/queries/paths';

import styles from './library.module.css';

export const dynamic = 'force-dynamic';

export default async function Library() {
  const [entries, paths] = await Promise.all([listCatalogue(), listPaths()]);
  const progressByWork = new Map(paths.map((path) => [path.workId, path]));

  const open = entries.filter((entry) => entry.hasPath);
  const unopened = entries.filter((entry) => !entry.hasPath);

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1 className={styles.title}>Library</h1>
        <p className={styles.subtitle}>
          <span className="data">{open.length}</span> walkable ·{' '}
          <span className="data">{unopened.length}</span> not open yet
        </p>
      </header>

      <section>
        <h2 className="eyebrow">Your paths</h2>
        <ul className={styles.paths}>
          {open.map((entry) => {
            const progress = progressByWork.get(entry.workId);
            const merged = progress?.mergedCount ?? 0;
            const total = progress?.questCount ?? 0;
            const pct = total === 0 ? 0 : Math.round((merged / total) * 100);

            return (
              <li key={entry.workId}>
                <Link href={`/path/${entry.workId}`} className={styles.path}>
                  <span className={styles.pathHead}>
                    <span className={styles.pathTitle}>{entry.title}</span>
                    <span className={`data ${styles.count}`}>
                      {merged}/{total}
                    </span>
                  </span>
                  <span className={styles.authors}>{entry.authors.join(', ')}</span>

                  <span
                    className={styles.meter}
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${merged} of ${total} quests merged`}
                  >
                    <span className={styles.meterFill} style={{ width: `${pct}%` }} />
                  </span>

                  {progress?.nextQuestTitle && (
                    <span className={styles.next}>
                      <span className={styles.nextLabel}>Next</span>
                      {progress.nextQuestTitle}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={styles.section}>
        <h2 className="eyebrow">Not open yet</h2>
        <ul className={styles.shelf}>
          {unopened.map((entry) => (
            <li key={entry.workId} className={styles.shelfItem}>
              <span className={styles.shelfTitle}>{entry.title}</span>
              <span className={styles.authors}>{entry.authors.join(', ')}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
