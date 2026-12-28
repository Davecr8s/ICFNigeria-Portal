import { buttonClass } from '@/ui/button';
import { questionGroups } from '@/website/faqs/questions';
import { QuestionsList } from '@/website/faqs/questions-list';
import { PageBody, PublicPageHero } from '@/website/page-hero';

export const metadata = {
  title: 'Frequently Asked Questions',
  description: 'Answers about coaching, ICF Nigeria, membership, events and the portal.',
};

export default function Page() {
  return (
    <>
      <PublicPageHero title="Frequently Asked Questions" photo="coaching" />
      <PageBody>
        <QuestionsList groups={questionGroups} />
        <section
          aria-labelledby="more"
          className="border-line mt-16 flex flex-wrap items-center justify-between gap-x-10 gap-y-5 border-t pt-8"
        >
          <div>
            <h2 id="more" className="text-title">
              Is your question not here?
            </h2>
            <p className="mt-1">
              Support helps with membership and the portal. For everything else, write to us.
            </p>
          </div>
          <div className="flex flex-wrap gap-4">
            <a href="/contact" className={buttonClass()}>
              Contact Us
            </a>
            <a href="/support" className={buttonClass('secondary')}>
              Go to Support
            </a>
          </div>
        </section>
      </PageBody>
    </>
  );
}
