import type { Metadata } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import './globals.css';
import { PracticeNotice } from './practice-notice';

// The same file the stylesheet asks for, so the browser fetches it once and early.
const readingFont = new URL(
  '../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
  import.meta.url,
);

export const metadata: Metadata = {
  title: { default: 'ICF Nigeria Portal', template: '%s | ICF Nigeria Portal' },
  // Stays out of search engines until ICF Nigeria approves a public launch.
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The security policy uses a per-request nonce, so pages cannot be prerendered.
  await connection();
  preload(readingFont.pathname, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  return (
    <html lang="en">
      <body>
        <PracticeNotice />
        {children}
      </body>
    </html>
  );
}
