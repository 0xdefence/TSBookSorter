import Link from 'next/link';

import styles from './StatStrip.module.css';

/**
 * Streak and XP, and the way through to your progress.
 *
 * Deliberately neutral. These are standing facts, not live state — colouring
 * them would compete with the one accent that marks what you can act on, and a
 * streak counter shouting every time you open the app is exactly the
 * manipulation this system is trying not to do. They sit in the same place on
 * every screen so they read as ambient rather than as a demand.
 */
export function StatStrip({
  xp,
  streak,
  initials = 'ER',
}: {
  xp: number;
  streak: number;
  initials?: string;
}) {
  return (
    <div className={styles.strip}>
      <span className={styles.stat}>
        <StreakIcon />
        <span className={styles.figure}>
          {streak}
          <span className={styles.unit}>{streak === 1 ? ' day' : ' days'}</span>
        </span>
      </span>

      <span className={styles.divider} aria-hidden />

      <span className={styles.stat}>
        <MasteryIcon />
        <span className={styles.figure}>
          {xp.toLocaleString('en-GB')}
          <span className={styles.unit}> XP</span>
        </span>
      </span>

      <Link href="/profile" className={styles.avatar} aria-label="Your progress">
        <span aria-hidden>{initials}</span>
      </Link>
    </div>
  );
}

function StreakIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="M12 3.5c2.8 3 4.2 5.4 4.2 7.4a4.2 4.2 0 0 1-8.4 0c0-.9.3-1.8.9-2.7.5 1 1.1 1.6 1.8 1.9-.3-2.3.2-4.5 1.5-6.6Z"
        stroke="currentColor"
        strokeLinejoin="round"
      />
      <path
        d="M7 13.8a5 5 0 0 0 10 0c0 3.7-2.2 6.7-5 6.7s-5-3-5-6.7Z"
        stroke="currentColor"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MasteryIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="M12 3.75 14.6 9l5.65.85-4.12 4.03.98 5.87L12 17l-5.11 2.75.98-5.87-4.12-4.03L9.4 9 12 3.75Z"
        stroke="currentColor"
        strokeLinejoin="round"
      />
    </svg>
  );
}
