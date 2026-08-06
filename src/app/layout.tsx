import type { Metadata, Viewport } from 'next';
import { Fraunces, Geist, Geist_Mono } from 'next/font/google';

import { TabBar } from '@/components/Shell/TabBar';
import { themeInitScript } from '@/components/Shell/ThemeToggle';

import './globals.css';
import styles from './shell.module.css';

/* The interface face. Neutral, high-legibility, designed for UI at small
 * sizes — everything you operate is set in this. */
const ui = Geist({
  subsets: ['latin'],
  variable: '--font-ui-face',
  display: 'swap',
});

/* The display face, used only for hero and milestone moments. `opsz` is
 * included so large settings stay elegant rather than merely big, and SOFT is
 * dialled up to keep the terminals rounded rather than sharp — the difference
 * between warm and academic. */
const display = Fraunces({
  subsets: ['latin'],
  axes: ['SOFT', 'opsz'],
  variable: '--font-display-face',
  display: 'swap',
});

const mono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-mono-face',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Erin',
  description: 'An AI learning companion. Understand it, then prove it.',
};

export const viewport: Viewport = {
  // A single value, matching --canvas in light. The app opens light for
  // everyone regardless of OS preference, so keying this to the OS scheme
  // would tint the browser chrome dark around a light app.
  themeColor: '#faf8f5',
  viewportFit: 'cover',
};

/**
 * The app shell.
 *
 * One column, one scroll container, one nav. Every screen fills the same frame
 * at every viewport, so moving between them reads as one surface changing
 * rather than a set of pages loading. The column is capped at a comfortable
 * reading measure and centred — stretching it to desktop width would break
 * both the measure and the thumb-reach the whole layout is built around.
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${ui.variable} ${display.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Applies a saved dark preference before the first paint. Without it,
            a learner who chose dark sees a white flash on every navigation. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <div className={styles.page}>
          <div className={styles.column}>
            <main className={styles.scroll}>{children}</main>
            <TabBar />
          </div>
        </div>
      </body>
    </html>
  );
}
