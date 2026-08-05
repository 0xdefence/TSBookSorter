import 'server-only';

import { getDb } from '@/db/server';
import { DEMO_LEARNER_ID } from '@/db/learner';
import { MASTERY_THRESHOLD } from '@/lib/constants';

export interface TrailSummary {
  workId: string;
  title: string;
  authors: string[];
  waypointCount: number;
  stampedCount: number;
  /**
   * The waypoint to resume at — the lowest-ordinal one not yet stamped.
   *
   * The single most useful thing the Log can tell you. Without it the home
   * screen is a list of books with numbers next to them, and you still have to
   * open one to find out what to do.
   */
  nextWaypointTitle: string | null;
}

export interface CatalogueEntry {
  workId: string;
  title: string;
  authors: string[];
  subjects: string[];
  /** False for catalogue entries with no ingested document — most of them. */
  hasTrail: boolean;
}

/**
 * Every work that has at least one waypoint, with its stamped count.
 *
 * A work with no waypoints is a catalogue entry, not a trail — 36 of the 39
 * seeded works are in that state — so the Log would be nothing but dead
 * entries if this did not filter.
 */
export async function listTrailsInProgress(): Promise<TrailSummary[]> {
  const db = getDb();

  const { data: stages, error: stagesError } = await db
    .from('stages')
    .select('id, ordinal, title, documents!inner(work_id, works!inner(id, title, authors))')
    .order('ordinal');
  if (stagesError) throw stagesError;

  const { data: mastery, error: masteryError } = await db
    .from('concept_mastery')
    .select('concept_id, level')
    .eq('user_id', DEMO_LEARNER_ID)
    .gte('level', MASTERY_THRESHOLD);
  if (masteryError) throw masteryError;

  const { data: stageConcepts, error: conceptsError } = await db
    .from('stage_concepts')
    .select('stage_id, concept_id');
  if (conceptsError) throw conceptsError;

  const masteredConcepts = new Set(mastery.map((row) => row.concept_id));
  const conceptsByStage = new Map<string, string[]>();
  for (const row of stageConcepts) {
    const list = conceptsByStage.get(row.stage_id) ?? [];
    list.push(row.concept_id);
    conceptsByStage.set(row.stage_id, list);
  }

  const byWork = new Map<string, TrailSummary>();
  for (const stage of stages) {
    const work = stage.documents.works;
    const summary = byWork.get(work.id) ?? {
      workId: work.id,
      title: work.title,
      authors: work.authors,
      waypointCount: 0,
      stampedCount: 0,
      nextWaypointTitle: null,
    };

    summary.waypointCount += 1;

    const concepts = conceptsByStage.get(stage.id) ?? [];
    // A waypoint teaching nothing counts as stamped, matching resolveTrail.
    if (concepts.every((id) => masteredConcepts.has(id))) {
      summary.stampedCount += 1;
    } else if (summary.nextWaypointTitle === null) {
      // Stages arrive ordered by ordinal, so the first unstamped one we see is
      // the lowest — which is the waypoint resolveTrail marks active.
      summary.nextWaypointTitle = stage.title;
    }

    byWork.set(work.id, summary);
  }

  return [...byWork.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/** Every work in the catalogue, flagged with whether it has a walkable trail. */
export async function listCatalogue(): Promise<CatalogueEntry[]> {
  const db = getDb();

  const { data: works, error: worksError } = await db
    .from('works')
    .select('id, title, authors, subjects')
    .order('title');
  if (worksError) throw worksError;

  const { data: stages, error: stagesError } = await db
    .from('stages')
    .select('documents!inner(work_id)');
  if (stagesError) throw stagesError;

  const withTrail = new Set(
    stages.map((stage) => stage.documents.work_id).filter((id): id is string => !!id),
  );

  return works.map((work) => ({
    workId: work.id,
    title: work.title,
    authors: work.authors,
    subjects: work.subjects,
    hasTrail: withTrail.has(work.id),
  }));
}
