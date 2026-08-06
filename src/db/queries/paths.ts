import 'server-only';

import { getDb } from '@/db/server';
import { DEMO_LEARNER_ID } from '@/db/learner';
import { MASTERY_THRESHOLD } from '@/lib/constants';
import type { WaypointInput } from '@/lib/readiness';

export interface PathSummary {
  workId: string;
  title: string;
  authors: string[];
  questCount: number;
  mergedCount: number;
  /** The quest to resume at — the lowest-ordinal one not yet merged. */
  nextQuestId: string | null;
  nextQuestTitle: string | null;
  /** Concepts the next quest teaches — what the Continue card promises. */
  nextQuestConceptCount: number;
}

export interface CatalogueEntry {
  workId: string;
  title: string;
  authors: string[];
  subjects: string[];
  /** False for catalogue entries with no ingested document — most of them. */
  hasPath: boolean;
}

export interface DependencyLabel {
  title: string;
  workTitle: string;
  conceptNames: string[];
}

export interface PathData {
  workId: string;
  title: string;
  authors: string[];
  quests: (WaypointInput & { chapterTitle: string | null })[];
  masteryByConceptId: Record<string, number>;
  /** Concepts each quest requires, accumulated from its prerequisite quests. */
  prerequisiteConceptIdsByStageId: Record<string, string[]>;
  /** Cross-path prerequisite stage ids, keyed by the requiring quest. */
  dependencies: Record<string, string[]>;
  dependencyLabels: Record<string, DependencyLabel>;
}

/**
 * Every work that has at least one quest, with its merged count.
 *
 * A work with no stages is a catalogue entry, not a path — most of the seeded
 * works are in that state — so the Library would be nothing but dead entries
 * if this did not filter.
 */
export async function listPaths(): Promise<PathSummary[]> {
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

  const byWork = new Map<string, PathSummary>();
  for (const stage of stages) {
    const work = stage.documents.works;
    const summary = byWork.get(work.id) ?? {
      workId: work.id,
      title: work.title,
      authors: work.authors,
      questCount: 0,
      mergedCount: 0,
      nextQuestId: null,
      nextQuestTitle: null,
      nextQuestConceptCount: 0,
    };

    summary.questCount += 1;

    const concepts = conceptsByStage.get(stage.id) ?? [];
    // A quest teaching nothing counts as merged, matching resolveTrail.
    if (concepts.every((id) => masteredConcepts.has(id))) {
      summary.mergedCount += 1;
    } else if (summary.nextQuestId === null) {
      // Stages arrive ordered by ordinal, so the first unmerged one we see is
      // the lowest — which is the quest resolveTrail marks current.
      summary.nextQuestId = stage.id;
      summary.nextQuestTitle = stage.title;
      summary.nextQuestConceptCount = concepts.length;
    }

    byWork.set(work.id, summary);
  }

  return [...byWork.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * The path Home opens on: the one you have started but not finished, else the
 * first one available.
 *
 * Picking by "most progress but still unfinished" beats picking alphabetically
 * because opening the app should land you where you left off, not at whatever
 * book happens to sort first.
 */
export async function currentPathId(): Promise<string | null> {
  const paths = await listPaths();
  if (paths.length === 0) return null;

  const started = paths
    .filter((path) => path.mergedCount > 0 && path.nextQuestId !== null)
    .sort((a, b) => b.mergedCount - a.mergedCount);

  const unfinished = paths.filter((path) => path.nextQuestId !== null);

  return (started[0] ?? unfinished[0] ?? paths[0]).workId;
}

/** Every work in the catalogue, flagged with whether it has a walkable path. */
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

  const withPath = new Set(
    stages.map((stage) => stage.documents.work_id).filter((id): id is string => !!id),
  );

  return works.map((work) => ({
    workId: work.id,
    title: work.title,
    authors: work.authors,
    subjects: work.subjects,
    hasPath: withPath.has(work.id),
  }));
}

export async function getPath(workId: string): Promise<PathData | null> {
  const db = getDb();

  const { data: work, error: workError } = await db
    .from('works')
    .select('id, title, authors')
    .eq('id', workId)
    .maybeSingle();
  if (workError) throw workError;
  if (!work) return null;

  const { data: stages, error: stagesError } = await db
    .from('stages')
    .select('id, ordinal, title, section_id, documents!inner(work_id), sections(title)')
    .eq('documents.work_id', workId)
    .order('ordinal');
  if (stagesError) throw stagesError;

  const stageIds = stages.map((s) => s.id);
  const onThisPath = new Set(stageIds);

  const { data: prereqs, error: prereqsError } = await db
    .from('stage_prereqs')
    .select('stage_id, prerequisite_stage_id')
    .in('stage_id', stageIds.length ? stageIds : [NO_MATCH]);
  if (prereqsError) throw prereqsError;

  // Every stage's concepts — including off-path prerequisites, whose concepts
  // are what a locked quest is actually waiting on.
  const referencedStageIds = [
    ...new Set([...stageIds, ...prereqs.map((p) => p.prerequisite_stage_id)]),
  ];

  const { data: stageConcepts, error: scError } = await db
    .from('stage_concepts')
    .select('stage_id, concepts!inner(id, canonical_name)')
    .in('stage_id', referencedStageIds.length ? referencedStageIds : [NO_MATCH]);
  if (scError) throw scError;

  const conceptsByStage = new Map<string, { id: string; name: string }[]>();
  for (const row of stageConcepts) {
    const list = conceptsByStage.get(row.stage_id) ?? [];
    list.push({ id: row.concepts.id, name: row.concepts.canonical_name });
    conceptsByStage.set(row.stage_id, list);
  }

  const { data: mastery, error: masteryError } = await db
    .from('concept_mastery')
    .select('concept_id, level')
    .eq('user_id', DEMO_LEARNER_ID);
  if (masteryError) throw masteryError;

  const masteryByConceptId: Record<string, number> = {};
  for (const row of mastery) masteryByConceptId[row.concept_id] = row.level;

  const quests = stages.map((stage) => ({
    id: stage.id,
    ordinal: stage.ordinal,
    title: stage.title,
    chapterTitle: stage.sections?.title ?? null,
    conceptIds: (conceptsByStage.get(stage.id) ?? []).map((c) => c.id),
    prerequisiteStageIds: prereqs
      .filter((p) => p.stage_id === stage.id)
      .map((p) => p.prerequisite_stage_id),
  }));

  const prerequisiteConceptIdsByStageId: Record<string, string[]> = {};
  for (const quest of quests) {
    prerequisiteConceptIdsByStageId[quest.id] = quest.prerequisiteStageIds.flatMap(
      (id) => (conceptsByStage.get(id) ?? []).map((c) => c.id),
    );
  }

  // A prerequisite stage that is NOT on this path is a cross-book dependency.
  const dependencies: Record<string, string[]> = {};
  const offPathStageIds = new Set<string>();
  for (const p of prereqs) {
    if (onThisPath.has(p.prerequisite_stage_id)) continue;
    (dependencies[p.stage_id] ??= []).push(p.prerequisite_stage_id);
    offPathStageIds.add(p.prerequisite_stage_id);
  }

  const dependencyLabels: Record<string, DependencyLabel> = {};
  if (offPathStageIds.size > 0) {
    const { data: offPath, error: offPathError } = await db
      .from('stages')
      .select('id, title, documents!inner(works!inner(title))')
      .in('id', [...offPathStageIds]);
    if (offPathError) throw offPathError;

    for (const stage of offPath) {
      dependencyLabels[stage.id] = {
        title: stage.title,
        workTitle: stage.documents.works.title,
        conceptNames: (conceptsByStage.get(stage.id) ?? []).map((c) => c.name),
      };
    }
  }

  return {
    workId: work.id,
    title: work.title,
    authors: work.authors,
    quests,
    masteryByConceptId,
    prerequisiteConceptIdsByStageId,
    dependencies,
    dependencyLabels,
  };
}

/** PostgREST needs a well-formed uuid even when the list is empty. */
const NO_MATCH = '00000000-0000-0000-0000-000000000000';
