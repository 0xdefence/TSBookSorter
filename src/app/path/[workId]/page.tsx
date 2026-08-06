import { notFound } from 'next/navigation';

import { QuestMap } from '@/components/Quest/QuestMap';
import { getPath } from '@/db/queries/paths';
import { getHeaderStats } from '@/db/queries/profile';

export const dynamic = 'force-dynamic';

export default async function PathPage({
  params,
}: {
  params: Promise<{ workId: string }>;
}) {
  const { workId } = await params;
  const [path, stats] = await Promise.all([getPath(workId), getHeaderStats()]);
  if (!path) notFound();

  return <QuestMap path={path} xp={stats.xp} streak={stats.streak} />;
}
