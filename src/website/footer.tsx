import { getEnv } from '@/platform/config/env';

/** The footer as it was. Step W09 gives the website its own. */
export function WebsiteFooter() {
  const { WEBSITE_URL } = getEnv();
  const links = [
    ...(WEBSITE_URL ? [{ label: 'ICF Nigeria website', href: WEBSITE_URL }] : []),
    { label: 'Support', href: '/support' },
    { label: 'Terms & Conditions', href: '/terms-and-conditions' },
    { label: 'Privacy', href: '/privacy' },
  ];
  return (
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
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-8 gap-y-1">
            {links.map(({ label, href }) => (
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
        <p className="w-full border-t border-white/30 pt-4 text-sm">
          © {new Date().getFullYear()} ICF Nigeria
        </p>
      </div>
    </footer>
  );
}
