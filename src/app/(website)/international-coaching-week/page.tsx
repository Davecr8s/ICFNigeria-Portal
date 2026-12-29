import { eventsLink } from '@/app/events/events-link';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { CoachingWeekDay } from '@/website/home/coaching-week';
import { coachingWeek } from '@/website/home/coaching-week-words';
import { publishedNews } from '@/website/lists/published';
import { articlePath, dayOf } from '@/website/news/paths';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { publishedWords } from '@/website/pages/published';
import { RichText } from '@/website/pages/rich-text';
import { Picture } from '@/website/picture';

export const generateMetadata = async () => ({
  title: coachingWeek.heading,
  description: (await publishedWords('coachingWeek')).text,
});

export default async function Page() {
  const words = await publishedWords('coachingWeek');
  const env = getEnv();
  const { heading, picture } = coachingWeek;
  const reports = (await publishedNews(env)).filter(({ title }) => title.includes(heading));
  return (
    <>
      <PublicPageHero title={heading} photo="conference" />
      <PageBody>
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-20">
          <div>
            <p className="max-w-prose text-xl leading-relaxed text-pretty">{words.text}</p>
            <CoachingWeekDay words={words} className="mt-6 text-xl font-semibold" />
            <RichText doc={words.news} className="mt-3 max-w-prose text-pretty" />
            <a href={eventsLink(env) ?? '/events'} className={`${buttonClass()} mt-8`}>
              Explore Events
            </a>
            {reports.length > 0 && (
              <section aria-labelledby="earlier" className="border-line mt-10 border-t pt-6">
                <h2 id="earlier" className="text-heading font-bold">
                  Earlier years
                </h2>
                <ul className="mt-2">
                  {reports.map((article) => (
                    <li key={article.address} className="py-2">
                      <a
                        href={articlePath(article)}
                        className="text-indigo hover:text-indigo-dark font-semibold underline underline-offset-4"
                      >
                        {article.title}
                      </a>
                      <p className="text-muted">{dayOf(article)}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          <Picture {...picture} sizes="(min-width: 1024px) 560px, 100vw" eager />
        </div>
      </PageBody>
    </>
  );
}
