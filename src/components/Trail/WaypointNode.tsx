import Link from 'next/link';

import type { ResolvedWaypoint } from '@/lib/readiness';
import type { OffTrailLabel } from '@/db/queries/waypoints';

import { WaypointMarker } from './WaypointMarker';
import { DetourSpur } from './DetourSpur';
import styles from './Trail.module.css';

export function WaypointNode({
  waypoint,
  blockedBy,
  detours,
  isLast,
}: {
  waypoint: ResolvedWaypoint;
  /** Titles of the waypoints this one is waiting on. */
  blockedBy: string[];
  /** Cross-work prerequisites this waypoint requires. */
  detours: OffTrailLabel[];
  isLast: boolean;
}) {
  const enterable = waypoint.state !== 'locked';

  // Both strings are built in JS rather than interpolated across JSX children.
  // This is a readability choice, not a testing requirement -- Testing
  // Library's getByText concatenates the text-node children of a single
  // element, so `{count} concept{s}` inside one <span> would match fine.
  // What genuinely breaks getByText is splitting a phrase across SIBLING
  // ELEMENTS (e.g. <span>{count}</span><span>concepts</span>), which is why
  // each label here is built as one string and rendered inside one element.
  const count = waypoint.conceptIds.length;
  const conceptLabel = `${count} concept${count === 1 ? '' : 's'}`;
  const blockedLabel = `Complete ${blockedBy.join(' and ')} to unlock this waypoint`;

  const body = (
    <>
      {waypoint.state === 'active' && <span className={styles.resume}>Resume here</span>}
      <span className={styles.waypointTitle}>{waypoint.title}</span>
      <span className={styles.conceptCount}>{conceptLabel}</span>
      {/* Locked states read as invitations, never a bare padlock. Naming the
          waypoint that unblocks this one is the difference between a closed
          door and a direction. */}
      {waypoint.state === 'locked' && blockedBy.length > 0 && (
        <span className={styles.blocked}>{blockedLabel}</span>
      )}
      {/* Detours live INSIDE the card of the waypoint that requires them. That
          is what makes overlap impossible, and it is also the truer reading: a
          detour is a property of this waypoint, not a thing floating beside
          it. */}
      {detours.map((detour) => (
        <DetourSpur key={`${detour.workTitle}-${detour.title}`} label={detour} />
      ))}
    </>
  );

  const classes = [
    styles.waypoint,
    styles[waypoint.state],
    waypoint.state === 'stamped' ? styles.covered : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <li className={classes} data-testid={`waypoint-${waypoint.state}`}>
      <div className={styles.rail}>
        <WaypointMarker state={waypoint.state} />
        {!isLast && <div className={styles.connector} />}
      </div>

      {enterable ? (
        <Link href={`/waypoint/${waypoint.id}`} className={styles.card}>
          {body}
        </Link>
      ) : (
        <div className={styles.card}>{body}</div>
      )}
    </li>
  );
}
