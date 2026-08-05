import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Trail } from '@/components/Trail/Trail';
import type { TrailData } from '@/db/queries/waypoints';

const base: TrailData = {
  workId: 'work-1',
  title: 'The Art of Writing Efficient Programs',
  waypoints: [
    {
      id: 'w0',
      ordinal: 0,
      title: 'Why Performance Matters',
      conceptIds: ['c0'],
      prerequisiteStageIds: [],
    },
    {
      id: 'w1',
      ordinal: 1,
      title: 'CPU Cache',
      conceptIds: ['c1'],
      prerequisiteStageIds: ['w0'],
    },
  ],
  masteryByConceptId: {},
  prerequisiteConceptIdsByStageId: { w0: [], w1: ['c0'] },
  offTrailPrereqs: {},
  offTrailLabels: {},
};

describe('Trail', () => {
  it('renders every waypoint title', () => {
    render(<Trail data={base} />);
    expect(screen.getByText('Why Performance Matters')).toBeDefined();
    expect(screen.getByText('CPU Cache')).toBeDefined();
  });

  it('marks exactly one waypoint as the active one', () => {
    render(<Trail data={base} />);
    expect(screen.getAllByTestId('waypoint-active')).toHaveLength(1);
  });

  it('names what a locked waypoint is waiting for, rather than showing a bare lock', () => {
    // The design system's voice rule: locked states read as invitations.
    render(<Trail data={base} />);
    expect(screen.getByText(/Complete Why Performance Matters/)).toBeDefined();
  });

  it('renders a detour spur with the work it comes from', () => {
    render(
      <Trail
        data={{
          ...base,
          offTrailPrereqs: { w1: ['other'] },
          offTrailLabels: {
            other: {
              title: 'The Memory Hierarchy',
              workTitle: 'Computer Systems',
              conceptNames: ['spatial locality'],
            },
          },
        }}
      />,
    );
    expect(screen.getByText('spatial locality')).toBeDefined();
    expect(screen.getByText(/Computer Systems/)).toBeDefined();
  });

  it('drops a spur whose target stage has no label rather than crashing', () => {
    // A cross-work prerequisite can point at a stage on a work whose document
    // was never ingested. The row exists; the label does not.
    render(<Trail data={{ ...base, offTrailPrereqs: { w1: ['ghost'] } }} />);
    expect(screen.queryByText('Detour')).toBeNull();
    expect(screen.getByText('CPU Cache')).toBeDefined();
  });

  it('renders a trail with no waypoints without crashing', () => {
    render(<Trail data={{ ...base, waypoints: [], prerequisiteConceptIdsByStageId: {} }} />);
    expect(screen.getByText(/No waypoints yet/)).toBeDefined();
  });

  it('renders a waypoint teaching 25 concepts without dropping any', () => {
    // Real extraction may produce far more concepts per stage than the demo
    // fixture's eight — see spec §12 item 5. This asserts the brief's concept
    // list is not silently truncated.
    const many = Array.from({ length: 25 }, (_, i) => `c${i}`);
    render(
      <Trail
        data={{
          ...base,
          waypoints: [{ ...base.waypoints[0], conceptIds: many }],
          prerequisiteConceptIdsByStageId: { w0: [] },
        }}
      />,
    );
    expect(screen.getByText('25 concepts')).toBeDefined();
  });
});
