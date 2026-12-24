import type { Metadata } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'ICF Nigeria Portal', template: '%s | ICF Nigeria Portal' },
  // Stays out of search engines until ICF Nigeria approves a public launch.
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The security policy uses a per-request nonce, so pages cannot be prerendered.
  await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
