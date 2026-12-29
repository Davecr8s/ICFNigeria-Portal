import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getEnv } from '@/platform/config/env';
import { Draft } from '@/website/draft';
import { publishedNews } from '@/website/lists/published';
import { ArticleText } from '@/website/news/article-text';
import { relatedTo } from '@/website/news/list';
import { articlePath, dayOf, newsPath } from '@/website/news/paths';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { ShownPicture } from '@/website/pictures/shown-picture';

type Props = { params: Promise<{ address: string }> };

async function find({ params }: Props) {
  const { address } = await params;
  return (await publishedNews(getEnv())).find((article) => article.address === address);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const article = await find(props);
  if (!article) return {};
  return {
    title: article.title,
    description: article.excerpt,
    ...(!article.approval && { robots: { index: false } }),
  };
}

export default async function Page(props: Props) {
  const article = await find(props);
  if (!article) notFound();
  const related = relatedTo(article, await publishedNews(getEnv()));
  return (
    <>
      <PublicPageHero
        title="News &amp; Articles"
        photo="development"
        heading={false}
        crumbs={[{ label: 'News & Articles', href: newsPath }]}
      />
      <PageBody>
        <article className="mx-auto max-w-3xl">
          <h1 className="font-display text-3xl leading-tight font-black tracking-tight text-pretty md:text-5xl md:leading-none">
            {article.title}
          </h1>
          <p className="text-muted mt-5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              <time dateTime={article.date}>{dayOf(article)}</time>
              {article.author && ` · ${article.author}`}
            </span>
            <span>{article.category}</span>
            {!article.approval && <Draft />}
          </p>
          {article.picture && (
            <ShownPicture
              picture={article.picture}
              alt={article.alt}
              sizes="(min-width: 860px) 768px, 100vw"
              className="mt-8"
              eager
            />
          )}
          <ArticleText doc={article.body} />
        </article>
        {related.length > 0 && (
          <section aria-labelledby="related" className="mx-auto mt-14 max-w-3xl">
            <h2 id="related" className="text-title">
              Related articles
            </h2>
            <ul className="divide-line border-line mt-4 divide-y border-y">
              {related.map((one) => (
                <li key={one.address}>
                  <a
                    href={articlePath(one)}
                    className="group grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[10rem_1fr]"
                  >
                    <time dateTime={one.date} className="text-muted">
                      {dayOf(one)}
                    </time>
                    <span className="group-hover:text-indigo font-semibold text-pretty underline-offset-4 group-hover:underline">
                      {one.title}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </PageBody>
    </>
  );
}
