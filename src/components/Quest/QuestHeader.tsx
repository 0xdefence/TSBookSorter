import Link from 'next/link';

import styles from './Quest.module.css';

/** Back chevron plus the chapter you are inside. Same on every quest screen. */
export function QuestHeader({
  backHref,
  eyebrow,
}: {
  backHref: string;
  eyebrow: string;
}) {
  return (
    <div className={styles.topBar}>
      <Link href={backHref} className={styles.back} aria-label="Back">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
          <path
            d="M14.5 5.5 8 12l6.5 6.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </Link>
      <span className={`eyebrow ${styles.crumb}`}>{eyebrow}</span>
    </div>
  );
}
