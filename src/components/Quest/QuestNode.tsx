import Link from 'next/link';

import { XP_PER_CONCEPT } from '@/lib/xp';
import type { QuestState } from '@/lib/quest-map';
import type { DependencyLabel } from '@/db/queries/paths';

import styles from './QuestMap.module.css';

export interface QuestNodeData {
  id: string;
  /** Position on the path, 1-based — what the current node displays. */
  n: number;
  title: string;
  chapterTitle: string | null;
  state: QuestState;
  conceptCount: number;
  /** −1…1, scaled to pixels by the CSS. */
  offset: number;
  /** Titles of quests on this path that must come first. */
  blockedBy: string[];
  /** Prerequisites that live in another book. */
  dependencies: DependencyLabel[];
}

export function QuestNode({ quest }: { quest: QuestNodeData }) {
  const locked = quest.state === 'locked';
  const reward = quest.conceptCount * XP_PER_CONCEPT;

  const body = (
    <>
      <span className={styles.circle}>
        {quest.state === 'merged' && <MergedGlyph />}
        {quest.state === 'locked' && <LockedGlyph />}
        {(quest.state === 'current' || quest.state === 'available') && (
          <span className={styles.number}>{quest.n}</span>
        )}
      </span>

      <span className={styles.label}>
        <span className={styles.questTitle}>{quest.title}</span>
        {!locked && reward > 0 && (
          <span className={styles.reward}>+{reward} XP</span>
        )}
        {quest.state === 'current' && <span className={styles.start}>Start</span>}
      </span>
    </>
  );

  return (
    <div
      className={`${styles.node} ${styles[quest.state]}`}
      style={{ '--offset': quest.offset } as React.CSSProperties}
      data-testid={`quest-${quest.state}`}
    >
      {locked ? (
        <div className={styles.nodeInner}>{body}</div>
      ) : (
        <Link href={`/quest/${quest.id}`} className={styles.nodeInner}>
          {body}
        </Link>
      )}

      {/* A locked quest names what unblocks it. A bare padlock is a closed
          door; a name is a direction. */}
      {locked && (quest.blockedBy.length > 0 || quest.dependencies.length > 0) && (
        <div className={styles.blocked}>
          {quest.blockedBy.length > 0 && (
            <span>Needs {quest.blockedBy.join(' and ')}</span>
          )}
          {quest.dependencies.map((dependency) => (
            <span key={`${dependency.workTitle}-${dependency.title}`} className={styles.dependency}>
              <span className={styles.dependencyTag}>Dependency</span>
              {dependency.title} — {dependency.workTitle}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function MergedGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="m5 12.5 4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LockedGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <rect x="4.75" y="10.25" width="14.5" height="9.5" rx="2.5" stroke="currentColor" />
      <path d="M8.25 10.25V7.5a3.75 3.75 0 0 1 7.5 0v2.75" stroke="currentColor" strokeLinecap="round" />
    </svg>
  );
}
