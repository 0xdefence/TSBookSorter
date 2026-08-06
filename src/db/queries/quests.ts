import 'server-only';

import { getDb } from '@/db/server';
import { DEMO_LEARNER_ID } from '@/db/learner';
import type { ConceptToGrade } from '@/lib/grading';

export interface QuestConcept extends ConceptToGrade {
  /** This learner's current level for the concept, 0 when never attempted. */
  level: number;
}

export interface QuestDetail {
  stageId: string;
  workId: string;
  pathTitle: string;
  chapterTitle: string | null;
  ordinal: number;
  title: string;
  concepts: QuestConcept[];
  /** Verbatim book text for the OPENING sections of this quest. */
  excerpt: string;
  /** How many sections the excerpt covers, and how many the quest spans. */
  excerptSections: number;
  totalSections: number;
  pageStart: number | null;
  pageEnd: number | null;
  /** The question the learner answers. Built from the concepts, not authored. */
  prompt: string;
}

/**
 * Everything the lesson and the exercise need for one quest.
 *
 * The lesson body is deliberately not invented. The extraction pipeline does
 * not yet write briefs, narratives or worked examples, so what this returns is
 * the two things that genuinely exist: the concepts the stage teaches, with
 * their definitions, and the book's own words for the chunk range the stage
 * spans. Fabricating a narrative here would make the screen look finished
 * while teaching content no book actually contains.
 */
export async function getQuest(stageId: string): Promise<QuestDetail | null> {
  const db = getDb();

  const { data: stage, error: stageError } = await db
    .from('stages')
    // One literal string, not a concatenation — the Supabase client infers the
    // row type from the select text, and a `+` expression erases it.
    .select(
      'id, ordinal, title, chunk_start, chunk_end, page_start, page_end, document_id, sections(title), documents!inner(work_id, works!inner(id, title))',
    )
    .eq('id', stageId)
    .maybeSingle();
  if (stageError) throw stageError;
  if (!stage) return null;

  const { data: stageConcepts, error: scError } = await db
    .from('stage_concepts')
    .select('concepts!inner(id, canonical_name, definition)')
    .eq('stage_id', stageId);
  if (scError) throw scError;

  const conceptIds = stageConcepts.map((row) => row.concepts.id);

  const { data: mastery, error: masteryError } = await db
    .from('concept_mastery')
    .select('concept_id, level')
    .eq('user_id', DEMO_LEARNER_ID)
    .in('concept_id', conceptIds.length ? conceptIds : [NO_MATCH]);
  if (masteryError) throw masteryError;

  const levelByConcept = new Map(mastery.map((row) => [row.concept_id, row.level]));

  const concepts: QuestConcept[] = stageConcepts.map((row) => ({
    id: row.concepts.id,
    name: row.concepts.canonical_name,
    definition: row.concepts.definition,
    level: levelByConcept.get(row.concepts.id) ?? 0,
  }));

  // chunk_start/chunk_end are chunk ORDINALS within the document, not ids.
  //
  // Capped deliberately. A stage can span a dozen sections of raw source prose,
  // and dropping all of it on the lesson would bury the concepts under exactly
  // the wall of text this screen exists to avoid. The cap is surfaced to the UI
  // via excerptSections/totalSections so the reader is told this is an opening
  // extract rather than being quietly shown a slice and left to assume it was
  // the whole chapter.
  const { data: chunks, error: chunksError } = await db
    .from('chunks')
    .select('ordinal, text')
    .eq('document_id', stage.document_id)
    .gte('ordinal', stage.chunk_start)
    .lte('ordinal', stage.chunk_end)
    .order('ordinal')
    .limit(EXCERPT_SECTION_CAP);
  if (chunksError) throw chunksError;

  return {
    stageId: stage.id,
    workId: stage.documents.works.id,
    pathTitle: stage.documents.works.title,
    chapterTitle: stage.sections?.title ?? null,
    ordinal: stage.ordinal,
    title: stage.title,
    concepts,
    excerpt: chunks.map((chunk) => chunk.text.trim()).join("\n\n"),
    excerptSections: chunks.length,
    totalSections: Math.max(0, stage.chunk_end - stage.chunk_start + 1),
    pageStart: stage.page_start,
    pageEnd: stage.page_end,
    prompt: promptFor(stage.title, concepts),
  };
}

/**
 * The exercise prompt.
 *
 * Naming the concepts matters. "Explain this chapter" invites a summary of
 * what the book said; naming what must be covered asks for the thing being
 * graded, which is whether you can reconstruct each concept yourself.
 */
export function promptFor(title: string, concepts: { name: string }[]): string {
  const names = concepts.map((concept) => concept.name);

  if (names.length === 0) return `Explain ${title} in your own words.`;
  if (names.length === 1) return `Explain ${names[0]} in your own words.`;

  const last = names[names.length - 1];
  const rest = names.slice(0, -1).join(', ');
  return `Explain ${rest} and ${last} in your own words, and how they relate.`;
}

/** Sections of source text the lesson will quote before it stops. */
const EXCERPT_SECTION_CAP = 3;

const NO_MATCH = '00000000-0000-0000-0000-000000000000';
