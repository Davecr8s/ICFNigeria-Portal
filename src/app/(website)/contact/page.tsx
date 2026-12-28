import { PrivacyNote } from '@/app/privacy-note';
import { contactOpen } from '@/modules/notifications';
import { enquiryTopics } from '@/platform/messages/support';
import { buttonClass } from '@/ui/button';
import { PageState } from '@/ui/page-state';
import { ContactForm } from '@/website/contact/contact-form';
import { office } from '@/website/contact/details';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { isPreview, publishedWords } from '@/website/pages/published';
import { RichText } from '@/website/pages/rich-text';
import { email, pages } from '@/website/social';

export const metadata = {
  title: 'Contact Us',
  description: 'Write to ICF Nigeria, or find our office in Ikoyi, Lagos.',
};

const link =
  'text-indigo hover:text-indigo-dark inline-block py-1 font-semibold underline underline-offset-4';

export default async function Page() {
  const words = await publishedWords('contact');
  return (
    <>
      <PublicPageHero title="Contact Us" photo="coaching" />
      <PageBody>
        <div className="grid gap-14 lg:grid-cols-[5fr_7fr] lg:gap-24">
          <div className="grid content-start gap-10">
            <section aria-labelledby="visit">
              <h2 id="visit" className="text-title">
                Our office
              </h2>
              <address className="mt-3 text-lg not-italic">
                <strong className="text-ink block">{office.name}</strong>
                {office.lines.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </address>
              {/* Google gets no address of this page, and the frame cannot lead the page elsewhere. */}
              {isPreview() ? (
                <p className="border-line bg-line mt-5 grid h-80 place-items-center border p-6">
                  The map stands here on the real page.
                </p>
              ) : (
                <iframe
                  src={office.embeddedMap}
                  title="Map: the office of ICF Nigeria in Ikoyi, Lagos"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                  className="border-line bg-line mt-5 block h-80 w-full border print:hidden"
                />
              )}
              <a
                href={office.map}
                target="_blank"
                rel="noopener noreferrer"
                className={`${buttonClass('secondary')} mt-4`}
              >
                <Pin />
                Open in Google Maps
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </section>
            <section aria-labelledby="email">
              <h2 id="email" className="text-title">
                Email
              </h2>
              <a href={`mailto:${email}`} className={`${link} mt-2 text-lg`}>
                {email}
              </a>
            </section>
            <section aria-labelledby="follow">
              <h2 id="follow" className="text-title">
                Follow us
              </h2>
              <ul className="mt-2 flex flex-wrap gap-x-6">
                {pages.map(({ name, href }) => (
                  <li key={name}>
                    <a href={href} target="_blank" rel="noopener noreferrer" className={link}>
                      {name}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="elsewhere" className="border-line border-t pt-8">
              <h2 id="elsewhere" className="text-heading">
                {words.moreHeading}
              </h2>
              <RichText doc={words.moreText} className="mt-2 max-w-prose text-pretty" />
              <a href="/support" className={link}>
                Go to Support
              </a>
            </section>
          </div>
          <section aria-labelledby="write">
            <h2 id="write" className="text-title">
              Send an enquiry
            </h2>
            {contactOpen() ? (
              <div className="mt-6 grid gap-6">
                <PrivacyNote />
                <ContactForm topics={enquiryTopics} />
              </div>
            ) : (
              <div className="mt-6">
                <PageState kind="notOpen" title="This form is not open yet">
                  Nothing can be sent from here at the moment. Please write to{' '}
                  <a href={`mailto:${email}`} className={link}>
                    {email}
                  </a>
                  .
                </PageState>
              </div>
            )}
          </section>
        </div>
      </PageBody>
    </>
  );
}

function Pin() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-5 shrink-0"
    >
      <path d="M10 18s6-5.2 6-10A6 6 0 004 8c0 4.8 6 10 6 10z" />
      <circle cx="10" cy="8" r="2" />
    </svg>
  );
}
