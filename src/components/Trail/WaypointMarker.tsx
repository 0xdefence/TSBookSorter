import type { ResolvedWaypoint } from '@/lib/readiness';

import styles from './Trail.module.css';

/**
 * The station on the rail.
 *
 * These were text glyphs (✓ ◉ ○ ●) rendered at body size, which is most of why
 * the trail read as unfinished — a typographic character cannot hold a stroke
 * weight or a fill, so every state looked like the same small smudge. Drawn
 * marks can carry the state properly.
 */
export function WaypointMarker({ state }: { state: ResolvedWaypoint['state'] }) {
  const common = {
    width: 28,
    height: 28,
    viewBox: '0 0 28 28',
    className: styles.marker,
    'aria-hidden': true,
  } as const;

  if (state === 'stamped') {
    return (
      <svg {...common}>
        <circle cx="14" cy="14" r="13" fill="var(--jade-500)" opacity="0.12" />
        <circle cx="14" cy="14" r="13" fill="none" stroke="var(--jade-500)" strokeWidth="2" />
        <path
          d="M8.5 14.5l3.8 3.8L19.5 11"
          fill="none"
          stroke="var(--jade-500)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (state === 'active') {
    return (
      <svg {...common}>
        <circle cx="14" cy="14" r="13" fill="var(--amber-500)" opacity="0.14" />
        <circle cx="14" cy="14" r="13" fill="none" stroke="var(--amber-500)" strokeWidth="2" />
        <circle cx="14" cy="14" r="5" fill="var(--amber-500)" />
      </svg>
    );
  }

  if (state === 'available') {
    return (
      <svg {...common}>
        <circle cx="14" cy="14" r="13" fill="none" stroke="var(--paper-400)" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <circle
        cx="14"
        cy="14"
        r="13"
        fill="none"
        stroke="var(--ink-600)"
        strokeWidth="2"
        strokeDasharray="3 4"
      />
      <circle cx="14" cy="14" r="3" fill="var(--ink-600)" />
    </svg>
  );
}
