'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { MIN_ANSWER_LENGTH } from '@/lib/constants';
import type { GradeResponse } from '@/lib/grading';

import { QuestHeader } from './QuestHeader';
import { ScoreRing } from './ScoreRing';
import styles from './Quest.module.css';

/**
 * The exercise and its result, in one component.
 *
 * They are deliberately not two routes. There is no attempts table, so the
 * grade exists only in the response — navigating away to render it would lose
 * the thing being rendered. Keeping both phases here also means the result
 * arrives in place, which is what makes it feel like a reply rather than a
 * page load.
 */
export function ProveIt({
  stageId,
  workId,
  title,
  prompt,
  eyebrow,
}: {
  stageId: string;
  workId: string;
  title: string;
  prompt: string;
  eyebrow: string;
}) {
  const router = useRouter();
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GradeResponse | null>(null);

  const canSubmit = answer.trim().length >= MIN_ANSWER_LENGTH && !busy;

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/quests/${stageId}/grade`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ note: answer }),
      });
      if (!response.ok) throw new Error(`Grading failed (${response.status})`);
      setResult((await response.json()) as GradeResponse);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Grading failed');
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <Feedback
        result={result}
        onContinue={() => {
          // refresh() so the map re-reads mastery and the node you just merged
          // is actually merged when you land back on it.
          router.push(`/path/${workId}`);
          router.refresh();
        }}
      />
    );
  }

  return (
    <article className={styles.screen}>
      <QuestHeader backHref={`/quest/${stageId}`} eyebrow={eyebrow} />

      <div className={styles.intro}>
        <span className={`${styles.tag} ${styles.tagExercise}`}>Exercise · Prove it</span>
        <h1 className={styles.prompt}>{prompt}</h1>
        <p className={styles.promptNote}>
          No multiple choice. Explain it like you would to a teammate.
        </p>
      </div>

      <div className={styles.body}>
        <label className={styles.srOnly} htmlFor="answer">
          Your answer to: {title}
        </label>
        <textarea
          id="answer"
          className={styles.textarea}
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
          placeholder="Type your answer here..."
          rows={8}
        />
        <div className={styles.counter}>
          <span className="data">{answer.length} characters</span>
          <span className="data">Min {MIN_ANSWER_LENGTH}</span>
        </div>
        {error && <p className={styles.error}>{error}</p>}
      </div>

      <div className={styles.action}>
        <button
          type="button"
          className={styles.primary}
          onClick={submit}
          disabled={!canSubmit}
        >
          {busy ? 'Grading…' : 'Submit Answer'}
        </button>
      </div>
    </article>
  );
}

function Feedback({
  result,
  onContinue,
}: {
  result: GradeResponse;
  onContinue: () => void;
}) {
  // The ring fills from zero on mount. Rendering it already full would show a
  // number; animating it shows a result arriving.
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const { tone, label } = verdictFor(result.scorePct);
  const landed = result.scores.filter((score) => score.missing === null);
  const missing = result.scores.filter((score) => score.missing !== null);

  return (
    <article className={styles.screen}>
      <div className={styles.verdict}>
        <ScoreRing pct={filled ? result.scorePct : 0} tone={tone} />
        <p className={`${styles.verdictLabel} ${styles[tone]}`}>{label}</p>
        <p className={styles.xpPill}>
          <span className="data">+{result.xpEarned} XP</span>
        </p>
        {result.offline && (
          <p className={styles.offline}>
            Scored offline by word overlap, not by a model — treat it as a rough
            signal, not an assessment.
          </p>
        )}
      </div>

      <div className={styles.body}>
        {landed.length > 0 && (
          <section className={styles.section}>
            <h2 className={`eyebrow ${styles.strong}`}>What you nailed</h2>
            <ul className={styles.points}>
              {landed.map((score) => (
                <li key={score.conceptId} className={styles.point}>
                  <CheckGlyph />
                  <span>{score.name}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {missing.length > 0 && (
          <section className={styles.section}>
            <h2 className={`eyebrow ${styles.partial}`}>What&rsquo;s missing</h2>
            <ul className={styles.points}>
              {missing.map((score) => (
                <li key={score.conceptId} className={styles.point}>
                  <span className={styles.dot} aria-hidden />
                  <span>{score.missing}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {missing.length === 0 && (
          <p className={styles.clean}>
            Clean sweep — you covered every concept on this quest.
          </p>
        )}
      </div>

      <div className={styles.action}>
        <button type="button" className={styles.continue} onClick={onContinue}>
          Continue
        </button>
      </div>
    </article>
  );
}

export function verdictFor(pct: number): {
  tone: 'strong' | 'good' | 'partial' | 'weak';
  label: string;
} {
  if (pct >= 85) return { tone: 'strong', label: 'Nailed It' };
  if (pct >= 65) return { tone: 'good', label: 'Solid Grasp' };
  if (pct >= 45) return { tone: 'partial', label: 'Getting There' };
  return { tone: 'weak', label: 'Needs Review' };
}

function CheckGlyph() {
  return (
    <svg className={styles.pointIcon} viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="m5 12.5 4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
