import { getEnv } from '@/platform/config/env';
import { Button } from '@/ui/button';
import { Field } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Draft } from '@/website/draft';
import { InPreparation } from '@/website/in-preparation';
import { articlePath, dayOf, newsPath, publishedArticles } from '@/website/news/articles';
import { hrefOf, listArticles, readFilter } from '@/website/news/list';
import { categories, type Article } from '@/website/news/types';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { Picture } from '@/website/picture';

export const metadata = {
  title: 'News & Articles',
  description: 'News of ICF Nigeria, and articles by its members.',
};

const link = 'text-indigo hover:text-indigo-dark font-semibold underline underline-offset-4';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const all = publishedArticles(getEnv());
  if (all.length === 0) return <InPreparation title="News & Articles" />;
  const filter = readFilter(await searchParams);
  const { articles, total, page, pages } = listArticles(all, filter);
  const { category, words } = filter;
  const filtered = Boolean(category || words);
  // The newest one leads, but only where nobody is looking for something else.
  const [featured, others] =
    !filtered && page === 1 ? [articles[0], articles.slice(1)] : [undefined, articles];
  return (
    <>
      <PublicPageHero title="News &amp; Articles" photo="development" />
      <PageBody>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <nav aria-label="Categories">
            <ul className="flex flex-wrap gap-x-6">
              {[undefined, ...categories].map((one) => (
                <li key={one ?? 'all'}>
                  <a
                    href={hrefOf(newsPath, { category: one, words, page: 1 })}
                    aria-current={one === category ? 'true' : undefined}
                    className="text-ink hover:text-indigo aria-[current]:border-indigo aria-[current]:text-indigo flex min-h-11 items-center border-b-3 border-transparent font-semibold"
                  >
                    {one ?? 'All'}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <form
            action={newsPath}
            role="search"
            aria-label="Articles"
            className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:w-auto"
          >
            {category && <input type="hidden" name="category" value={category} />}
            <Field
              key={words}
              label="Search the articles"
              name="words"
              defaultValue={words}
              maxLength={80}
              autoComplete="off"
            />
            <Button type="submit">Search</Button>
          </form>
        </div>

        {filtered && total > 0 && (
          <p className="mt-8">
            {total === 1 ? '1 article' : `${total} articles`}
            {words && <> for “{words}”</>}
            {category && ` in ${category}`}.{' '}
            <a href={newsPath} className={link}>
              Show all
            </a>
          </p>
        )}
        {total === 0 && (
          <div className="mt-10">
            <PageState kind="empty" title="No article fits">
              Try other words, or{' '}
              <a href={newsPath} className={link}>
                see all articles
              </a>
              .
            </PageState>
          </div>
        )}

        {featured && <Featured article={featured} />}
        {others.length > 0 && (
          <section aria-labelledby="latest">
            <h2 id="latest" className={featured ? 'text-title mt-14' : 'sr-only'}>
              {featured ? 'Latest articles' : 'Articles'}
            </h2>
            <ul className="divide-line border-line mt-6 divide-y border-y">
              {others.map((article) => (
                <Row key={article.address} article={article} />
              ))}
            </ul>
          </section>
        )}
        {pages > 1 && (
          <nav aria-label="Pages of articles" className="mt-8">
            <ul className="flex flex-wrap items-center gap-2">
              {Array.from({ length: pages }, (_, index) => index + 1).map((one) => (
                <li key={one}>
                  <a
                    href={hrefOf(newsPath, { ...filter, page: one })}
                    aria-label={`Page ${one}`}
                    aria-current={one === page ? 'page' : undefined}
                    className="rounded-control border-control text-ink hover:border-ink aria-[current]:bg-indigo grid size-11 place-items-center border bg-white font-semibold aria-[current]:border-transparent aria-[current]:text-white"
                  >
                    {one}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </PageBody>
    </>
  );
}

function About({ article }: { article: Article }) {
  return (
    <p className="text-muted flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>
        <time dateTime={article.date}>{dayOf(article)}</time>
        {article.author && ` · ${article.author}`}
      </span>
      <span>{article.category}</span>
      {!article.approval && <Draft />}
    </p>
  );
}

function Featured({ article }: { article: Article }) {
  const { picture } = article;
  return (
    <article className="mt-10 grid gap-6 lg:grid-cols-[7fr_5fr] lg:items-center lg:gap-14">
      <Picture
        path={`/images/news/${picture.file}`}
        width={picture.width}
        height={picture.height}
        alt={picture.alt}
        sizes="(min-width: 1024px) 700px, 100vw"
        eager
      />
      <div>
        <About article={article} />
        <h2 className="font-display mt-2 text-3xl leading-tight font-black tracking-tight text-pretty md:text-4xl">
          <a
            href={articlePath(article)}
            className="hover:text-indigo underline-offset-4 hover:underline"
          >
            {article.title}
          </a>
        </h2>
        <p className="mt-4 max-w-prose text-lg text-pretty">{article.excerpt}</p>
      </div>
    </article>
  );
}

function Row({ article }: { article: Article }) {
  const { picture } = article;
  return (
    <li className="grid gap-6 py-8 md:grid-cols-[2fr_1fr] md:gap-12">
      <div>
        <About article={article} />
        <h3 className="font-display mt-2 text-2xl leading-tight font-bold text-pretty">
          <a
            href={articlePath(article)}
            className="hover:text-indigo underline-offset-4 hover:underline"
          >
            {article.title}
          </a>
        </h3>
        <p className="mt-3 max-w-prose text-pretty">{article.excerpt}</p>
      </div>
      <div className="max-md:order-first">
        <Picture
          path={`/images/news/${picture.file}`}
          width={picture.width}
          height={picture.height}
          alt={picture.alt}
          sizes="(min-width: 768px) 380px, 100vw"
          className="md:max-h-64 md:object-contain md:object-top"
        />
      </div>
    </li>
  );
}
