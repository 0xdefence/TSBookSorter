import { notFound } from 'next/navigation';

import { Lesson } from '@/components/Quest/Lesson';
import { getQuest } from '@/db/queries/quests';

export const dynamic = 'force-dynamic';

export default async function QuestPage({
  params,
}: {
  params: Promise<{ stageId: string }>;
}) {
  const { stageId } = await params;
  const quest = await getQuest(stageId);
  if (!quest) notFound();

  return <Lesson quest={quest} />;
}
