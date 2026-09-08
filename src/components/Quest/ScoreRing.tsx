import styles from './Quest.module.css';

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const TONE: Record<string, string> = {
  strong: 'var(--success)',
  good: 'var(--success)',
  partial: 'var(--warning)',
  weak: 'var(--error)',
};

/** The score, as an arc that fills. `pct` starts at 0 so it animates in. */
export function ScoreRing({ pct, tone }: { pct: number; tone: string }) {
  const offset = CIRCUMFERENCE - (CIRCUMFERENCE * pct) / 100;

  return (
    <div className={styles.ring}>
      <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden>
        <circle
          cx="64"
          cy="64"
          r={RADIUS}
          fill="none"
          stroke="var(--line)"
          strokeWidth="10"
        />
        <circle
          cx="64"
          cy="64"
          r={RADIUS}
          fill="none"
          stroke={TONE[tone] ?? 'var(--success)'}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          transform="rotate(-90 64 64)"
          className={styles.ringArc}
        />
      </svg>
      <span className={styles.ringValue}>{pct}%</span>
    </div>
  );
}
