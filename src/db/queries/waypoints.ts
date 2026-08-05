import 'server-only';

import { getDb } from '@/db/server';
import { DEMO_LEARNER_ID } from '@/db/learner';
import type { WaypointInput } from '@/lib/readiness';

export interface OffTrailLabel {
  title: string;
  workTitle: string;
  conceptNames: string[];
}

export interface TrailData {
  workId: string;
  title: string;
  waypoints: WaypointInput[];
  masteryByConceptId: Record<string, number>;
  /** Concepts each waypoint requires, accumulated from its prerequisite stages. */
  prerequisiteConceptIdsByStageId: Record<string, string[]>;
  /** Cross-work prerequisite stage ids, keyed by the requiring waypoint. */
  offTrailPrereqs: Record<string, string[]>;
  offTrailLabels: Record<string, OffTrailLabel>;
}

export async function getTrail(workId: string): Promise<TrailData | null> {
  const db = getDb();

  const { data: work, error: workError } = await db
    .from('works')
    .select('id, title')
    .eq('id', workId)
    .maybeSingle();
  if (workError) throw workError;
  if (!work) return null;

  const { data: stages, error: stagesError } = await db
    .from('stages')
    .select('id, ordinal, title, documents!inner(work_id)')
    .eq('documents.work_id', workId)
    .order('ordinal');
  if (stagesError) throw stagesError;

  const stageIds = stages.map((s) => s.id);
  const onThisTrail = new Set(stageIds);

  const { data: prereqs, error: prereqsError } = await db
    .from('stage_prereqs')
    .select('stage_id, prerequisite_stage_id')
    .in('stage_id', stageIds.length ? stageIds : ['00000000-0000-0000-0000-000000000000']);
  if (prereqsError) throw prereqsError;

  // Every stage's concepts — including off-trail prerequisites, whose concepts
  // are what a locked waypoint is actually waiting on.
  const referencedStageIds = [
    ...new Set([...stageIds, ...prereqs.map((p) => p.prerequisite_stage_id)]),
  ];

  const { data: stageConcepts, error: scError } = await db
    .from('stage_concepts')
    .select('stage_id, concepts!inner(id, canonical_name)')
    .in(
      'stage_id',
      referencedStageIds.length
        ? referencedStageIds
        : ['00000000-0000-0000-0000-000000000000'],
    );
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

  const waypoints: WaypointInput[] = stages.map((stage) => ({
    id: stage.id,
    ordinal: stage.ordinal,
    title: stage.title,
    conceptIds: (conceptsByStage.get(stage.id) ?? []).map((c) => c.id),
    prerequisiteStageIds: prereqs
      .filter((p) => p.stage_id === stage.id)
      .map((p) => p.prerequisite_stage_id),
  }));

  const prerequisiteConceptIdsByStageId: Record<string, string[]> = {};
  for (const waypoint of waypoints) {
    prerequisiteConceptIdsByStageId[waypoint.id] = waypoint.prerequisiteStageIds.flatMap(
      (id) => (conceptsByStage.get(id) ?? []).map((c) => c.id),
    );
  }

  // A prerequisite stage that is NOT on this trail is a detour.
  const offTrailPrereqs: Record<string, string[]> = {};
  const offTrailStageIds = new Set<string>();
  for (const p of prereqs) {
    if (onThisTrail.has(p.prerequisite_stage_id)) continue;
    (offTrailPrereqs[p.stage_id] ??= []).push(p.prerequisite_stage_id);
    offTrailStageIds.add(p.prerequisite_stage_id);
  }

  const offTrailLabels: Record<string, OffTrailLabel> = {};
  if (offTrailStageIds.size > 0) {
    const { data: offTrail, error: offTrailError } = await db
      .from('stages')
      .select('id, title, documents!inner(works!inner(title))')
      .in('id', [...offTrailStageIds]);
    if (offTrailError) throw offTrailError;

    for (const stage of offTrail) {
      offTrailLabels[stage.id] = {
        title: stage.title,
        workTitle: stage.documents.works.title,
        conceptNames: (conceptsByStage.get(stage.id) ?? []).map((c) => c.name),
      };
    }
  }

  return {
    workId: work.id,
    title: work.title,
    waypoints,
    masteryByConceptId,
    prerequisiteConceptIdsByStageId,
    offTrailPrereqs,
    offTrailLabels,
  };
}
