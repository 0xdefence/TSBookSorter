import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Trail } from '@/components/Trail/Trail';
import { getTrail } from '@/db/queries/waypoints';

import styles from './trail.module.css';

// Reads the database per request — never prerender. Without this, `npm run
// build` attempts to prerender the route, calls getDb(), and fails wherever no
// database is configured. CI is exactly that environment.
export const dynamic = 'force-dynamic';

export default async function TrailPage({
  params,
}: {
  params: Promise<{ workId: string }>;
}) {
  const { workId } = await params;
  const data = await getTrail(workId);
  if (!data) notFound();

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1>{data.title}</h1>
        <Link href="/" className={styles.back}>
          The Log
        </Link>
      </header>
      <Trail data={data} />
    </main>
  );
}
