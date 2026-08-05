import { resolveTrail } from '@/lib/readiness';
import { layoutTrail } from '@/lib/trailLayout';
import type { TrailData } from '@/db/queries/waypoints';

import { WaypointNode } from './WaypointNode';
import { DetourSpur } from './DetourSpur';
import styles from './Trail.module.css';

export function Trail({ data }: { data: TrailData }) {
  const resolved = resolveTrail(
    data.waypoints,
    data.masteryByConceptId,
    data.prerequisiteConceptIdsByStageId,
  );
  const { nodes, spurs, height } = layoutTrail(resolved, data.offTrailPrereqs);

  if (resolved.length === 0) {
    return <p className={styles.empty}>No waypoints yet on this trail.</p>;
  }

  const byId = new Map(resolved.map((w) => [w.id, w]));
  const titleById = new Map(resolved.map((w) => [w.id, w.title]));

  return (
    <div className={styles.trail} style={{ height }}>
      {nodes.map((node) => {
        const waypoint = byId.get(node.waypointId)!;
        const blockedBy = waypoint.prerequisiteStageIds
          .map((id) => titleById.get(id) ?? data.offTrailLabels[id]?.title)
          .filter((title): title is string => !!title);

        return (
          <WaypointNode
            key={node.waypointId}
            waypoint={waypoint}
            x={node.x}
            y={node.y}
            blockedBy={blockedBy}
          />
        );
      })}

      {spurs.map((spur) => {
        const label = data.offTrailLabels[spur.toWaypointId];
        if (!label) return null;
        return (
          <DetourSpur
            key={`${spur.fromWaypointId}-${spur.toWaypointId}`}
            label={label}
            x={spur.x}
            y={spur.y}
          />
        );
      })}
    </div>
  );
}
