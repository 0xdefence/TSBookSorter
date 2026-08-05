import type { OffTrailLabel } from '@/db/queries/waypoints';

import styles from './Trail.module.css';

/**
 * A prerequisite that lives in a different book.
 *
 * Rendered as an inset inside the waypoint card that requires it. It used to
 * be absolutely positioned beside the card, which is how it ended up drawn on
 * top of the very text it was annotating.
 */
export function DetourSpur({ label }: { label: OffTrailLabel }) {
  return (
    <span className={styles.spur}>
      <span className={styles.spurLabel}>Detour</span>
      <span className={styles.spurConcepts}>{label.conceptNames.join(', ')}</span>
      <span className={styles.spurWork}>
        {label.title} — {label.workTitle}
      </span>
    </span>
  );
}
