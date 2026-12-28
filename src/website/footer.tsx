import { getEnv } from '@/platform/config/env';
import { office } from './contact/details';
import { copyright, footerGroups, legalLinks } from './footer-links';
import { email, SocialLinks } from './social';

const link = 'hover:text-cyan underline-offset-4 transition-colors hover:underline';
const row = `${link} flex min-h-11 items-center py-1 lg:min-h-9`;
const heading = 'mb-2 text-sm font-semibold tracking-wider uppercase';

function Logo() {
  return (
    // next/image writes inline styles, which the security policy blocks.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/icf-nigeria-white-318.webp"
      alt="ICF Nigeria Chapter"
      width={106}
      height={44}
      loading="lazy"
    />
  );
}

/** The footer of the whole website. Pages where somebody signs in, joins or orders have `SmallFooter`. */
export function GlobalFooter() {
  return (
    <footer className="on-ink bg-graphite text-white print:hidden">
      <div className="px-gutter mx-auto max-w-7xl pt-12 pb-6 lg:pt-16">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-[1.35fr_0.85fr_1.15fr_1.35fr_1.15fr] lg:gap-x-8">
          <div className="col-span-full grid content-start justify-items-start gap-4 md:col-span-2 lg:col-span-1">
            <Logo />
            <p className="max-w-56 text-white/85">ICF Nigeria, empowering coaches nationwide</p>
            <SocialLinks label="Follow ICF Nigeria" />
          </div>
          {footerGroups(getEnv()).map(({ title, links }) => (
            <nav key={title} aria-labelledby={`footer-${title.toLowerCase()}`}>
              <h2 id={`footer-${title.toLowerCase()}`} className={heading}>
                {title}
              </h2>
              <ul>
                {links.map(({ label, href }) => (
                  <li key={label}>
                    <a href={href} className={row}>
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          <section
            aria-labelledby="footer-contact"
            className="md:col-start-3 md:row-start-1 lg:col-auto lg:row-auto"
          >
            <h2 id="footer-contact" className={heading}>
              Contact
            </h2>
            <a href={`mailto:${email}`} className={`${row} break-all`}>
              {email}
            </a>
            <address className="mt-1 leading-relaxed text-white/85 not-italic">
              {office.lines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>
          </section>
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-x-10 gap-y-2 border-t border-white/25 pt-4 text-sm">
          <p className="text-white/85">{copyright}</p>
          <nav aria-label="Legal and support">
            <ul className="flex flex-wrap gap-x-6">
              {legalLinks.map(({ label, href }) => (
                <li key={label}>
                  <a href={href} className={`${link} flex min-h-11 items-center`}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}

/** For pages with one task. `admin` adds the way to the administrators' sign-in, on the sign-in page only. */
export function SmallFooter({ admin }: { admin: boolean }) {
  const { WEBSITE_URL } = getEnv();
  const links = [
    ...(WEBSITE_URL ? [{ label: 'ICF Nigeria website', href: WEBSITE_URL }] : []),
    ...(admin ? [{ label: 'ICF Admin', href: '/admin', newTab: true }] : []),
    ...legalLinks,
  ];
  return (
    <footer className="on-ink bg-graphite text-white print:hidden">
      <div className="px-gutter mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-10 gap-y-4 py-6">
        <Logo />
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-8 gap-y-1">
            {links.map(({ label, href, ...rest }) => (
              <li key={label}>
                <a
                  href={href}
                  {...('newTab' in rest && { target: '_blank', rel: 'noopener noreferrer' })}
                  className={`${link} flex min-h-11 items-center`}
                >
                  {label}
                  {'newTab' in rest && <span className="sr-only"> (opens in a new tab)</span>}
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
