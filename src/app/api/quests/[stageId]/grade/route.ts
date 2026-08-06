import { NextResponse } from 'next/server';

import { getDb } from '@/db/server';
import { DEMO_LEARNER_ID } from '@/db/learner';
import { getQuest } from '@/db/queries/quests';
import { gradeOffline, type GradeResponse } from '@/lib/grading';
import { XP_PER_CONCEPT } from '@/lib/xp';
import { MIN_ANSWER_LENGTH } from '@/lib/constants';

export const dynamic = 'force-dynamic';

/**
 * Grade a submission and write what it proved.
 *
 * The write is the whole point of the loop: until this runs, every quest on
 * every path shows 0/N forever. It upserts `concept_mastery`, which is the one
 * table the map, the profile, XP, the streak and the commit grid all read.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ stageId: string }> },
) {
  const { stageId } = await params;

  let note: unknown;
  try {
    ({ note } = await request.json());
  } catch {
    return NextResponse.json({ error: 'Malformed body' }, { status: 400 });
  }

  if (typeof note !== 'string' || note.trim().length < MIN_ANSWER_LENGTH) {
    return NextResponse.json(
      { error: `Write at least ${MIN_ANSWER_LENGTH} characters` },
      { status: 422 },
    );
  }

  const quest = await getQuest(stageId);
  if (!quest) return NextResponse.json({ error: 'No such quest' }, { status: 404 });

  if (quest.concepts.length === 0) {
    return NextResponse.json(
      { error: 'This quest teaches no concepts yet, so there is nothing to grade' },
      { status: 409 },
    );
  }

  const result = gradeOffline(quest.concepts, note);

  // Mastery never regresses. A weaker second attempt at a concept you already
  // hold must not un-teach it — otherwise revisiting a quest is punished, and
  // the only safe strategy becomes never opening one again.
  const previousLevel = new Map(quest.concepts.map((c) => [c.id, c.level]));
  const gradedAt = new Date().toISOString();

  let xpEarned = 0;
  const rows = result.scores.map((score) => {
    const before = previousLevel.get(score.conceptId) ?? 0;
    const after = Math.max(before, score.level);
    xpEarned += Math.round(after * XP_PER_CONCEPT) - Math.round(before * XP_PER_CONCEPT);

    return {
      user_id: DEMO_LEARNER_ID,
      concept_id: score.conceptId,
      level: after,
      evidence: { note, gradedAt, offline: result.offline, rawLevel: score.level },
      // Touched on every attempt, even one that improves nothing. The streak
      // and the commit grid are meant to record that you turned up.
      updated_at: gradedAt,
    };
  });

  const db = getDb();
  const { error } = await db
    .from('concept_mastery')
    .upsert(rows, { onConflict: 'user_id,concept_id' });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const meanLevel =
    result.scores.reduce((sum, score) => sum + score.level, 0) / result.scores.length;

  const response: GradeResponse = {
    ...result,
    scorePct: Math.round(meanLevel * 100),
    xpEarned,
  };

  return NextResponse.json(response);
}
