import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { LastAction } from '@/app/last-action';
import { LoadingNotice } from '@/app/loading-notice';
import { getEnv } from '@/platform/config/env';
import { GlobalFooter, SmallFooter } from './footer';
import { WebsiteHeader, type AdminHeader } from './header';
import { ViewCounter } from './views/counter';
import './website.css';

/** The frame of every page that a visitor can open. Signed-in pages keep `PageShell`. */
export async function WebsiteFrame({
  children,
  edgeToEdge = false,
  portal = false,
  admin,
  footer = 'global',
}: {
  children: ReactNode;
  /** The page fills the space between header and footer itself, without a margin around it. */
  edgeToEdge?: boolean;
  /** Only for the sign-in page. */
  portal?: boolean;
  /** For administrators: no quick links on top, and room for "Sign Out" after the menu. */
  admin?: AdminHeader;
  /** `small` where somebody signs in, joins or orders. `sign-in` is the same with the link for administrators. */
  footer?: 'global' | 'small' | 'sign-in';
}) {
  await connection();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="bg-ink sr-only z-40 px-4 py-3 text-white focus:not-sr-only focus:absolute"
      >
        Skip to main content
      </a>
      {!admin && getEnv().PAGE_VIEWS_MODE === 'open' && <ViewCounter />}
      <WebsiteHeader portal={portal} admin={admin} />
      <main
        id="main"
        tabIndex={-1}
        className={`flex-1 focus:outline-none ${edgeToEdge ? 'flex flex-col' : 'px-gutter py-section mx-auto w-full max-w-7xl print:p-0'}`}
      >
        <LoadingNotice />
        <LastAction />
        {children}
      </main>
      {footer === 'global' ? <GlobalFooter /> : <SmallFooter admin={footer === 'sign-in'} />}
    </div>
  );
}
