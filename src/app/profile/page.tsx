import { ThemeToggle } from '@/components/Shell/ThemeToggle';
import { getProfile } from '@/db/queries/profile';

import styles from './profile.module.css';

export const dynamic = 'force-dynamic';

const RAMP = [
  'var(--grid-0)',
  'var(--grid-1)',
  'var(--grid-2)',
  'var(--grid-3)',
  'var(--grid-4)',
];

export default async function Profile() {
  const profile = await getProfile();

  return (
    <main className={styles.main}>
      <header className={styles.identity}>
        <span className={styles.avatar} aria-hidden>
          ER
        </span>
        <span>
          <h1 className={styles.name}>Demo Learner</h1>
          <p className={styles.rank}>{profile.rank}</p>
        </span>
        {/* Appearance lives here rather than in the header of every screen —
            it is a preference you set once, not a control you reach for. */}
        <span className={styles.appearance}>
          <ThemeToggle />
        </span>
      </header>

      {profile.nextRank && (
        <p className={styles.toNext}>
          <span className="data">{profile.nextRank.remaining.toLocaleString('en-GB')}</span>{' '}
          XP to {profile.nextRank.name}
        </p>
      )}

      <div className={styles.stats}>
        {/* Only the streak can be "live", and only while it is actually
            running. Every other figure is a standing total and stays neutral. */}
        <Stat
          value={profile.streak}
          label={profile.streak === 1 ? 'Day streak' : 'Day streak'}
          tone={profile.streak > 0 ? styles.live : undefined}
        />
        <Stat value={profile.xp.toLocaleString('en-GB')} label="Total XP" />
        <Stat
          value={`${profile.mergedConcepts}/${profile.totalConcepts}`}
          label="Concepts"
        />
      </div>

      <section className={styles.section}>
        <h2 className="eyebrow">Commit History</h2>
        <div className={styles.grid}>
          {profile.cells.map((cell) => (
            <span
              key={cell.day}
              className={styles.cell}
              style={{ background: RAMP[cell.level] }}
              title={`${cell.day} — ${cell.count} concept${cell.count === 1 ? '' : 's'} advanced`}
            />
          ))}
        </div>
        {/* The grid records days a concept moved forward, not days you sat
            down. concept_mastery holds one row per concept, so a re-attempt
            moves its date rather than adding one. */}
        <p className={styles.note}>Last 70 days · a cell marks a concept advanced</p>
      </section>

      <section className={styles.section}>
        <h2 className="eyebrow">Badges</h2>
        <ul className={styles.badges}>
          {profile.badges.map((badge) => (
            <li
              key={badge.name}
              className={badge.earned ? `${styles.badge} ${styles.earned}` : styles.badge}
              title={badge.hint}
            >
              {badge.name}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function Stat({
  value,
  label,
  tone,
}: {
  value: string | number;
  label: string;
  tone?: string;
}) {
  return (
    <div className={styles.stat}>
      <span className={tone ? `${styles.statValue} ${tone}` : styles.statValue}>
        {value}
      </span>
      <span className={styles.statLabel}>{label}</span>
    </div>
  );
}
