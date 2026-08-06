import { MASTERY_THRESHOLD } from './constants';

export interface ConceptToGrade {
  id: string;
  name: string;
  definition: string;
}

export interface ConceptScore {
  conceptId: string;
  name: string;
  /** 0–1. Compared against MASTERY_THRESHOLD to decide the stamp. */
  level: number;
  /** What the note failed to show, in the mentor voice. Null when it landed. */
  missing: string | null;
}

export interface GradeResult {
  scores: ConceptScore[];
  stamped: boolean;
  /** True when scored without a model. The UI must say so. */
  offline: boolean;
}

/**
 * What the grading route sends back to the result screen.
 *
 * Declared here rather than in the route module so the client component can
 * import the type without reaching into a file that pulls in `server-only`.
 */
export interface GradeResponse extends GradeResult {
  /** Mean concept level as a whole percentage — what the ring displays. */
  scorePct: number;
  /** XP this submission actually added, after the mastery write. */
  xpEarned: number;
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for',
  'is', 'are', 'was', 'were', 'be', 'been', 'it', 'its', 'that', 'this',
  'with', 'as', 'by', 'from', 'you', 'your', 'they', 'them', 'which', 'when',
  'can', 'will', 'not', 'has', 'have', 'had', 'than', 'then', 'so', 'if',
]);

function terms(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3 && !STOP_WORDS.has(w)),
  );
}

/**
 * Score a note without a model.
 *
 * Deliberately DETERMINISTIC — no randomness. A grader that returns a
 * different number for the same note is worse than useless: it teaches the
 * learner that the score is noise, and it cannot be tested.
 *
 * This measures vocabulary overlap, which is not understanding. It exists so
 * the loop can be walked end to end before an OPENROUTER_API_KEY is set, and
 * every result it produces is flagged `offline: true` so the UI can say
 * plainly that it is not a real assessment.
 */
export function gradeOffline(
  concepts: ConceptToGrade[],
  note: string,
): GradeResult {
  const written = terms(note);

  const scores = concepts.map<ConceptScore>((concept) => {
    const expected = terms(`${concept.name} ${concept.definition}`);
    const hits = [...expected].filter((t) => written.has(t)).length;
    const level = expected.size === 0 ? 0 : Math.min(1, hits / Math.min(expected.size, 6));

    return {
      conceptId: concept.id,
      name: concept.name,
      level: Number(level.toFixed(2)),
      missing:
        level >= MASTERY_THRESHOLD
          ? null
          : `Your note doesn't yet show how ${concept.name} works. Try explaining it in your own words rather than naming it.`,
    };
  });

  return {
    scores,
    stamped: scores.length > 0 && scores.every((s) => s.level >= MASTERY_THRESHOLD),
    offline: true,
  };
}

/** Concepts whose score fell short — what the draft mark lists. */
export function shortfalls(result: GradeResult): ConceptScore[] {
  return result.scores.filter((s) => s.level < MASTERY_THRESHOLD);
}

/** Concepts the note demonstrated. */
export function landed(result: GradeResult): ConceptScore[] {
  return result.scores.filter((s) => s.level >= MASTERY_THRESHOLD);
}
