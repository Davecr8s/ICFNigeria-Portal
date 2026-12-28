import { eventsLink } from '@/app/events/events-link';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { coachingWeek, CoachingWeekDay } from '@/website/home/coaching-week';
import { articlePath, dayOf, publishedArticles } from '@/website/news/articles';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { Picture } from '@/website/picture';

export const metadata = { title: coachingWeek.heading, description: coachingWeek.text };

export default function Page() {
  const env = getEnv();
  const { heading, text, picture, news } = coachingWeek;
  const reports = publishedArticles(env).filter(({ title }) => title.includes(heading));
  return (
    <>
      <PublicPageHero title={heading} photo="conference" />
      <PageBody>
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-20">
          <div>
            <p className="max-w-prose text-xl leading-relaxed text-pretty">{text}</p>
            <CoachingWeekDay className="mt-6 text-xl font-semibold" />
            <p className="mt-3 max-w-prose text-pretty">{news}</p>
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
