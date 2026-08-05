import Link from 'next/link';

import type { ResolvedWaypoint } from '@/lib/readiness';

import styles from './Trail.module.css';

const MARK: Record<ResolvedWaypoint['state'], string> = {
  stamped: '✓',
  active: '◉',
  available: '○',
  locked: '●',
};

export function WaypointNode({
  waypoint,
  x,
  y,
  blockedBy,
}: {
  waypoint: ResolvedWaypoint;
  x: number;
  y: number;
  /** Titles of the waypoints this one is waiting on. */
  blockedBy: string[];
}) {
  const enterable = waypoint.state !== 'locked';

  // Both strings are built in JS rather than interpolated across JSX children.
  // JSX would emit "25", " concept", "s" as three text nodes, and Testing
  // Library's getByText matches per text node — so the assertion for
  // "25 concepts" would fail against markup that renders correctly.
  const count = waypoint.conceptIds.length;
  const conceptLabel = `${count} concept${count === 1 ? '' : 's'}`;
  const blockedLabel = `Complete ${blockedBy.join(' and ')} to unlock this waypoint`;

  const body = (
    <>
      <span className={styles.mark} aria-hidden>
        {MARK[waypoint.state]}
      </span>
      <span className={styles.waypointTitle}>{waypoint.title}</span>
      <span className={styles.conceptCount}>{conceptLabel}</span>
      {/* Locked states read as invitations, never a bare padlock. Naming the
          waypoint that unblocks this one is the difference between a closed
          door and a direction. */}
      {waypoint.state === 'locked' && blockedBy.length > 0 && (
        <span className={styles.blocked}>{blockedLabel}</span>
      )}
    </>
  );

  return (
    <div
      className={`${styles.waypoint} ${styles[waypoint.state]}`}
      style={{ left: x, top: y }}
      data-testid={`waypoint-${waypoint.state}`}
    >
      {enterable ? (
        <Link href={`/waypoint/${waypoint.id}`} className={styles.waypointLink}>
          {body}
        </Link>
      ) : (
        body
      )}
    </div>
  );
}
