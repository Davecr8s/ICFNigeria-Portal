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
        <div className="px-gutter mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 py-4">
          <Link href="/" className="flex items-center gap-4">
            {/* next/image writes inline styles, which the security policy blocks. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/icf-nigeria.png" alt="ICF Nigeria Chapter" width={106} height={44} />
            <span className="border-line text-ink border-l pl-4 font-semibold">Portal</span>
          </Link>
          {actions}
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="px-gutter py-section mx-auto w-full max-w-7xl flex-1 focus:outline-none"
      >
        {children}
      </main>
    </div>
  );
}

export function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid max-w-xl justify-items-start gap-5">
      <h1 className="text-title">{title}</h1>
      {children}
    </div>
  );
}
