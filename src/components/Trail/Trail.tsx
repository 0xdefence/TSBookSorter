import { resolveTrail } from '@/lib/readiness';
import type { TrailData } from '@/db/queries/waypoints';

import { WaypointNode } from './WaypointNode';
import styles from './Trail.module.css';

/**
 * The trail: waypoints in reading order, top to bottom.
 *
 * There is no coordinate arithmetic here any more. Waypoints are list items
 * and detours are their children, so the browser does the layout — and the
 * things that used to break (centring, narrow viewports, a card growing
 * taller than the gap allotted to it) cannot break.
 */
export function Trail({ data }: { data: TrailData }) {
  const resolved = resolveTrail(
    data.waypoints,
    data.masteryByConceptId,
    data.prerequisiteConceptIdsByStageId,
  );

  if (resolved.length === 0) {
    return <p className={styles.empty}>No waypoints yet on this trail.</p>;
  }

  const titleById = new Map(resolved.map((w) => [w.id, w.title]));

  return (
    <ol className={styles.trail}>
      {resolved.map((waypoint, index) => {
        const blockedBy = waypoint.prerequisiteStageIds
          .map((id) => titleById.get(id) ?? data.offTrailLabels[id]?.title)
          .filter((title): title is string => !!title);

        // A prerequisite this trail does not contain lives in another book —
        // which is exactly what a detour is.
        const detours = (data.offTrailPrereqs[waypoint.id] ?? [])
          .map((id) => data.offTrailLabels[id])
          .filter(Boolean);

        return (
          <WaypointNode
            key={waypoint.id}
            waypoint={waypoint}
            blockedBy={blockedBy}
            detours={detours}
            isLast={index === resolved.length - 1}
          />
        );
      })}
    </ol>
  );
}
