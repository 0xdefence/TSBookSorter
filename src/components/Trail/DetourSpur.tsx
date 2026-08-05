import type { OffTrailLabel } from '@/db/queries/waypoints';

import styles from './Trail.module.css';

export function DetourSpur({
  label,
  x,
  y,
}: {
  label: OffTrailLabel;
  x: number;
  y: number;
}) {
  return (
    <div className={styles.spur} style={{ left: x, top: y }}>
      <span className={styles.spurLabel}>Detour</span>
      <span className={styles.spurConcepts}>{label.conceptNames.join(', ')}</span>
      <span className={styles.spurWork}>
        {label.title} — {label.workTitle}
      </span>
    </div>
  );
}
