import Link from 'next/link';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { websiteMenu } from './menu';
import { MainNavigation, PageLink } from './navigation';
import { email, SocialLinks } from './social';

function SearchLink({ className }: { className: string }) {
  return (
    <PageLink
      href="/search"
      className={`text-ink hover:text-indigo aria-[current=page]:text-indigo rounded-control size-11 place-items-center transition-colors ${className}`}
    >
      <span className="sr-only">Search</span>
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden="true"
        className="size-5"
      >
        <path d="M14 8.5a5.5 5.5 0 11-11 0 5.5 5.5 0 0111 0zM12.5 12.5L17 17" />
      </svg>
    </PageLink>
  );
}

const quick =
  'hover:text-cyan flex h-11 items-center underline-offset-4 aria-[current=page]:underline hover:underline focus-visible:-outline-offset-4';

/** Two rows that stay in view together. `portal` adds the word beside the logo, on the sign-in page only. */
export function WebsiteHeader({ portal }: { portal: boolean }) {
  const { utility, main } = websiteMenu(getEnv());
  return (
    <header className="website-header z-30 print:hidden">
      <div className="on-ink bg-indigo-dark text-sm font-medium text-white">
        <div className="px-gutter mx-auto flex h-11 max-w-7xl items-center justify-between gap-4">
          <div className="flex items-center">
            <SocialLinks />
            <span aria-hidden="true" className="mr-4 ml-2 hidden h-5 w-px bg-white/40 lg:block" />
            <a href={`mailto:${email}`} className={`${quick} max-lg:hidden`}>
              {email}
            </a>
          </div>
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
            <SearchLink className="grid lg:hidden" />
            <MainNavigation
              entries={main}
              tight={portal}
              phoneOnly={
                <div className="grid justify-items-start gap-2">
                  <a href={utility[1]!.href} className={buttonClass()}>
                    Apply for Membership
                  </a>
                  {[utility[0]!, { label: email, href: `mailto:${email}` }].map(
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
            <SearchLink className="hidden lg:grid" />
          </div>
        </div>
      </div>
    </header>
  );
}
