import Link from 'next/link';
import type { ReactNode } from 'react';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { websiteMenu } from './menu';
import { MainNavigation, PageLink } from './navigation';
import { SearchBox } from './search/search-box';
import { email, SocialLinks } from './social';

const quick =
  'hover:text-cyan flex h-11 items-center underline-offset-4 aria-[current=page]:underline hover:underline focus-visible:-outline-offset-4';

/** What an administrator's page puts after the main menu. Before signing in there is nothing to put there. */
export type AdminHeader = { signOut?: ReactNode };

/**
 * Two rows that stay in view together. `portal` adds the word beside the logo, on the sign-in page only. `admin` leaves
 * out every link for joining and signing in.
 */
export function WebsiteHeader({ portal, admin }: { portal: boolean; admin?: AdminHeader }) {
  const { utility, main } = websiteMenu(getEnv());
  return (
    <header className="website-header z-30 print:hidden">
      <div className="on-ink bg-indigo-dark text-sm font-medium text-white">
        <div className="px-gutter mx-auto flex h-11 max-w-7xl items-center justify-between gap-4">
          <div className="flex items-center">
            <SocialLinks />
            <span
              aria-hidden="true"
              className={`mr-4 ml-2 hidden h-5 w-px bg-white/40 ${admin ? 'sm:block' : 'lg:block'}`}
            />
            <a
              href={`mailto:${email}`}
              className={`${quick} ${admin ? 'max-sm:hidden' : 'max-lg:hidden'}`}
            >
              {email}
            </a>
          </div>
          {!admin && (
            <nav aria-label="Quick links">
              <ul className="flex items-center gap-5 lg:gap-6">
                {utility.map(({ label, href }) => (
                  <li key={label} className="max-md:hidden">
                    <PageLink href={href} className={quick}>
                      {label}
                    </PageLink>
                  </li>
                ))}
                <li>
                  <PageLink
                    href="/sign-in"
                    className="hover:text-cyan flex h-11 items-center font-semibold transition-colors focus-visible:-outline-offset-2"
                  >
                    <span className="rounded-control border border-current px-3 py-1">Sign In</span>
                  </PageLink>
                </li>
              </ul>
            </nav>
          )}
        </div>
      </div>
      <div className="border-line relative border-b bg-white">
        <div className="px-gutter mx-auto flex h-17 max-w-7xl items-center justify-between gap-2 lg:h-20">
          <Link
            href="/"
            className={`flex shrink-0 items-center gap-4 ${portal ? 'max-[24.5rem]:gap-2' : ''}`}
          >
            {/* next/image writes inline styles, which the security policy blocks. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/icf-nigeria-318.webp"
              alt="ICF Nigeria Chapter"
              width={106}
              height={44}
            />
            {portal && (
              <span className="border-line text-ink border-l pl-4 font-semibold max-[24.5rem]:pl-2">
                Portal
              </span>
            )}
          </Link>
          <div className="flex items-center gap-1 sm:gap-2">
            <MainNavigation
              entries={main}
              tight={portal}
              phoneOnly={
                <div className="grid justify-items-start gap-2">
                  {admin ? (
                    admin.signOut && <div className="sm:hidden">{admin.signOut}</div>
                  ) : (
                    <a href={utility[1]!.href} className={buttonClass()}>
                      Apply for Membership
                    </a>
                  )}
                  {[...(admin ? [] : [utility[0]!]), { label: email, href: `mailto:${email}` }].map(
                    ({ label, href }) => (
                      <a
                        key={label}
                        href={href}
                        className="text-indigo flex min-h-11 items-center font-semibold underline underline-offset-4"
                      >
                        {label}
                      </a>
                    ),
                  )}
                </div>
              }
            />
            {admin?.signOut && (
              <div className="whitespace-nowrap max-sm:hidden">{admin.signOut}</div>
            )}
            <SearchBox />
          </div>
        </div>
      </div>
    </header>
  );
}
