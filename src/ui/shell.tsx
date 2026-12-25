import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteMenu, type MenuItem } from './site-menu';

export function Shell({
  children,
  actions,
  menu,
  footer = [],
}: {
  children: ReactNode;
  actions?: ReactNode;
  menu?: MenuItem[];
  /** An item without an address is shown as not available yet. */
  footer?: { label: string; href?: string }[];
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="bg-ink sr-only z-20 px-4 py-3 text-white focus:not-sr-only focus:absolute"
      >
        Skip to main content
      </a>
      <header className="border-line relative border-b bg-white print:hidden">
        <div className="px-gutter mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 py-4">
          <Link href="/" className="flex items-center gap-4">
            {/* next/image writes inline styles, which the security policy blocks. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/icf-nigeria-318.webp"
              alt="ICF Nigeria Chapter"
              width={106}
              height={44}
            />
            <span className="border-line text-ink border-l pl-4 font-semibold">Portal</span>
          </Link>
          {menu && <SiteMenu items={menu} />}
          {actions}
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="px-gutter py-section mx-auto w-full max-w-7xl flex-1 print:p-0 focus:outline-none"
      >
        {children}
      </main>
      <footer className="on-ink bg-indigo-dark text-white print:hidden">
        <div className="px-gutter mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-10 gap-y-6 py-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/icf-nigeria-white-318.webp"
            alt="ICF Nigeria Chapter"
            width={106}
            height={44}
            loading="lazy"
          />
          {footer.length > 0 && (
            <ul className="flex flex-wrap gap-x-8 gap-y-1">
              {footer.map(({ label, href }) => (
                <li key={label} className="flex min-h-11 items-center">
                  {href ? (
                    <a href={href} className="py-2 underline underline-offset-4 hover:text-cyan">
                      {label}
                    </a>
                  ) : (
                    <span>{label}: not available yet</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </footer>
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
