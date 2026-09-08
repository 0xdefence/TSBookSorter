import { notFound } from 'next/navigation';

import { ProveIt } from '@/components/Quest/ProveIt';
import { getQuest } from '@/db/queries/quests';

export const dynamic = 'force-dynamic';

export default async function ProvePage({
  params,
}: {
  params: Promise<{ stageId: string }>;
}) {
  const { stageId } = await params;
  const quest = await getQuest(stageId);
  if (!quest) notFound();

  return (
    <ProveIt
      stageId={quest.stageId}
      workId={quest.workId}
      title={quest.title}
      prompt={quest.prompt}
      eyebrow={quest.chapterTitle ?? quest.pathTitle}
    />
  );
}
