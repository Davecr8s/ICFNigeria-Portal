import Link from 'next/link';
import type { ReactNode } from 'react';

export function Shell({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="bg-ink sr-only z-10 px-4 py-3 text-white focus:not-sr-only focus:absolute"
      >
        Skip to main content
      </a>
      <header className="border-line border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
          <Link href="/" className="text-ink text-lg font-bold">
            ICF Nigeria Portal
          </Link>
          {actions}
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-5 py-12 md:py-20">
        {children}
      </main>
    </div>
  );
}

export function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid max-w-xl justify-items-start gap-5">
      <h1 className="text-3xl md:text-4xl">{title}</h1>
      {children}
    </div>
  );
}
