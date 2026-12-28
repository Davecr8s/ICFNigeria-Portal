import { buttonClass } from '@/ui/button';
import { QuestionsList } from '@/website/faqs/questions-list';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { publishedQuestions } from '@/website/lists/published';
import { publishedWords } from '@/website/pages/published';
import { RichText } from '@/website/pages/rich-text';

export const metadata = {
  title: 'Frequently Asked Questions',
  description: 'Answers about coaching, ICF Nigeria, membership, events and the portal.',
};

export default async function Page() {
  const words = await publishedWords('faqs');
  return (
    <>
      <PublicPageHero title="Frequently Asked Questions" photo="coaching" />
      <PageBody>
        <QuestionsList groups={await publishedQuestions()} />
        <section
          aria-labelledby="more"
          className="border-line mt-16 flex flex-wrap items-center justify-between gap-x-10 gap-y-5 border-t pt-8"
        >
          <div>
            <h2 id="more" className="text-title">
              {words.moreHeading}
            </h2>
            <RichText doc={words.moreText} className="mt-1" />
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
