'use client';

import { useEffect, useState } from 'react';

import styles from './ThemeToggle.module.css';

export const THEME_KEY = 'erin-theme';

/**
 * The script that runs before first paint.
 *
 * Theme has to be on the root element BEFORE the browser paints, or a learner
 * who chose dark gets a white flash on every navigation. React cannot do this
 * — it runs after hydration — so this is injected synchronously in <head>.
 * It is the only inline script in the app, and it reads one key.
 */
export const themeInitScript = `
try {
  var t = localStorage.getItem('${THEME_KEY}');
  if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
} catch (e) {}
`;

type Theme = 'light' | 'dark';

/**
 * Light / dark switch.
 *
 * The app deliberately opens light for everyone rather than following the OS —
 * the warm canvas is the designed default, and dark is an accommodation the
 * learner opts into. The choice persists.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light');
  const [ready, setReady] = useState(false);

  // Read what the pre-paint script already applied, rather than assuming.
  useEffect(() => {
    const applied = document.documentElement.getAttribute('data-theme');
    setTheme(applied === 'dark' ? 'dark' : 'light');
    setReady(true);
  }, []);

  function toggle() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);

    if (next === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }

    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private browsing with storage denied. The toggle still works for this
      // session; it simply will not be remembered.
    }
  }

  const dark = theme === 'dark';

  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={toggle}
      aria-pressed={ready ? dark : undefined}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={dark ? 'Light' : 'Dark'}
    >
      <span className={styles.icon}>{dark ? <SunIcon /> : <MoonIcon />}</span>
      <span className={styles.label}>{dark ? 'Light' : 'Dark'}</span>
    </button>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <circle cx="12" cy="12" r="4.25" stroke="currentColor" />
      <path
        d="M12 2.75v2M12 19.25v2M21.25 12h-2M4.75 12h-2M18.36 5.64l-1.42 1.42M7.06 16.94l-1.42 1.42M18.36 18.36l-1.42-1.42M7.06 7.06 5.64 5.64"
        stroke="currentColor"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.25 8.25 0 1 0 10.2 10.2Z"
        stroke="currentColor"
        strokeLinejoin="round"
      />
    </svg>
  );
}
