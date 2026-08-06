'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import styles from './TabBar.module.css';

/**
 * The bottom nav.
 *
 * It hides itself inside a quest. Once you are in the learn → prove → result
 * sequence you are in a flow with one way forward and one way back, and a nav
 * offering two sideways exits is an invitation to abandon it.
 */
export function TabBar() {
  const pathname = usePathname();

  if (pathname.startsWith('/quest/')) return null;

  const tabs = [
    {
      href: '/',
      label: 'Learn',
      icon: <HomeIcon />,
      match: (p: string) => p === '/' || p.startsWith('/path'),
    },
    {
      href: '/library',
      label: 'Library',
      icon: <LibraryIcon />,
      match: (p: string) => p.startsWith('/library'),
    },
    {
      href: '/profile',
      label: 'Progress',
      icon: <ProgressIcon />,
      match: (p: string) => p.startsWith('/profile'),
    },
  ];

  return (
    <nav className={styles.bar} aria-label="Main">
      {tabs.map((tab) => {
        const active = tab.match(pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={active ? `${styles.tab} ${styles.active}` : styles.tab}
            aria-current={active ? 'page' : undefined}
          >
            <span className={styles.icon}>{tab.icon}</span>
            <span className={styles.label}>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/* Outline icons, one stroke weight from the token, currentColor throughout —
 * so the active state is a single CSS rule rather than a colour threaded
 * through every path. */

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="M3.5 10.2 12 3.8l8.5 6.4V19a1.5 1.5 0 0 1-1.5 1.5h-3.2v-5.3H8.2v5.3H5A1.5 1.5 0 0 1 3.5 19v-8.8Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LibraryIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10v16H5.5A1.5 1.5 0 0 1 4 18.5v-13Z"
        stroke="currentColor"
        strokeLinejoin="round"
      />
      <path
        d="M13 4h5.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H13V4Z"
        stroke="currentColor"
        strokeLinejoin="round"
      />
      <path d="M13 9h7" stroke="currentColor" strokeLinecap="round" />
    </svg>
  );
}

function ProgressIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <circle
        cx="12"
        cy="12"
        r="8.25"
        stroke="currentColor"
        opacity="0.35"
      />
      <path
        d="M12 3.75a8.25 8.25 0 0 1 8.25 8.25"
        stroke="currentColor"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="2.25" stroke="currentColor" />
    </svg>
  );
}
