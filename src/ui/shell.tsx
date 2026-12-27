import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteMenu, type MenuItem } from './site-menu';

export function Shell({
  children,
  actions,
  menu,
  footer = [],
  owner,
  edgeToEdge = false,
}: {
  children: ReactNode;
  actions?: ReactNode;
  menu?: MenuItem[];
  footer?: MenuItem[];
  /** Whose portal it is, for the copyright line. */
  owner?: string;
  /** The page fills the space between header and footer itself, without a margin around it. */
  edgeToEdge?: boolean;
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
        className={`flex-1 focus:outline-none ${edgeToEdge ? 'flex flex-col' : 'px-gutter py-section mx-auto w-full max-w-7xl print:p-0'}`}
      >
        {children}
      </main>
      <footer className="on-ink bg-indigo-dark text-white print:hidden">
        <div className="px-gutter mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-10 gap-y-4 py-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/icf-nigeria-white-318.webp"
            alt="ICF Nigeria Chapter"
            width={106}
            height={44}
            loading="lazy"
          />
          {footer.length > 0 && (
            <nav aria-label="Footer">
              <ul className="flex flex-wrap gap-x-8 gap-y-1">
                {footer.map(({ label, href }) => (
                  <li key={label}>
                    <a
                      href={href}
                      className="hover:text-cyan flex min-h-11 items-center underline-offset-4 hover:underline"
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {owner && (
            <p className="w-full border-t border-white/30 pt-4 text-sm">
              © {new Date().getFullYear()} {owner}
            </p>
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
