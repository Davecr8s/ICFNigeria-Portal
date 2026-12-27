import { getEnv } from '@/platform/config/env';
import { Navigation } from '@/ui/navigation';
import { PageState } from '@/ui/page-state';
import { Alert } from '@/ui/status';
import { BackToSignIn } from './back-to-sign-in';
import { anchorOf, mayShow, type Approval, type LegalPart, type LegalSection } from './legal';
import { WebsiteFrame } from '@/website/frame';

const top = 'top-of-page';

/** The terms and the privacy notice: numbered sections, a list of them that stays in view, and what is still open. */
export function LegalPage({
  title,
  intro,
  sections,
  approval,
}: {
  title: string;
  intro: string;
  sections: LegalSection[];
  approval: Approval;
}) {
  if (!mayShow(getEnv(), approval))
    return (
      <WebsiteFrame>
        <div className="grid max-w-2xl gap-6">
          <BackToSignIn />
          <h1 className="font-display text-4xl font-black tracking-tight md:text-5xl">{title}</h1>
          <PageState kind="notOpen" title="Not published yet">
            ICF Nigeria is still reviewing this text. It appears here once it is approved.
          </PageState>
        </div>
      </WebsiteFrame>
    );
  return (
    <WebsiteFrame>
      <header id={top} className="grid max-w-3xl justify-items-start gap-5">
        <BackToSignIn />
        <h1 className="font-display text-4xl font-black tracking-tight md:text-5xl">{title}</h1>
        <p className="text-lg">{intro}</p>
        {approval ? (
          <p className="text-muted">
            Last updated {approval.on}. Version {approval.version}, approved by {approval.by}.
          </p>
        ) : (
          <Alert tone="warning" title="Draft for review. Not approved, and not in force">
            ICF Nigeria and its legal advisers have not approved these words. Points marked “To be
            decided” wait for their answer.
          </Alert>
        )}
      </header>
      <div className="mt-10 grid gap-10 lg:mt-14 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-16">
        <div className="lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto">
          <Navigation
            label="On this page"
            items={sections.map((section, index) => ({
              label: `${index + 1}. ${section.title}`,
              href: `#${anchorOf(section.title)}`,
            }))}
          />
        </div>
        <div className="grid max-w-[68ch] gap-12">
          {sections.map((section, index) => (
            <section
              key={section.title}
              id={anchorOf(section.title)}
              aria-labelledby={`${anchorOf(section.title)}-title`}
              className="grid gap-4 leading-relaxed"
            >
              <h2 id={`${anchorOf(section.title)}-title`} className="text-2xl">
                {index + 1}. {section.title}
              </h2>
              {section.parts.map((part, place) => (
                <Part key={place} part={part} />
              ))}
              {/* A long way down. Each says from where, so that no two links sound the same. */}
              {index % 5 === 4 && (
                <a
                  href={`#${top}`}
                  className="text-indigo inline-flex min-h-11 items-center justify-self-start underline underline-offset-4"
                >
                  Back to top<span className="sr-only"> from {section.title}</span>
                </a>
              )}
            </section>
          ))}
          <div className="border-line flex flex-wrap items-center justify-between gap-x-8 border-t pt-6">
            <BackToSignIn />
            <a
              href={`#${top}`}
              className="text-indigo inline-flex min-h-11 items-center underline underline-offset-4"
            >
              Back to top
            </a>
          </div>
        </div>
      </div>
    </WebsiteFrame>
  );
}

function Part({ part }: { part: LegalPart }) {
  if (typeof part === 'string') return <p>{part}</p>;
  if ('list' in part)
    return (
      <ul className="grid list-disc gap-2 pl-6">
        {part.list.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    );
  return (
    <p className="border-warning bg-warning-soft border-l-4 px-4 py-3">
      <strong className="text-warning">To be decided:</strong> {part.open}
    </p>
  );
}
