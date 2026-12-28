import { getEnv } from '@/platform/config/env';
import { Draft } from '@/website/draft';
import { InPreparation } from '@/website/in-preparation';
import { articlePath, dayOf, publishedArticles } from '@/website/news/articles';
import { Picture } from '@/website/picture';

export const metadata = { title: 'News & Articles' };

export default function Page() {
  const articles = publishedArticles(getEnv());
  if (articles.length === 0) return <InPreparation title="News & Articles" />;
  return (
    <>
      <h1 className="font-display text-4xl font-black tracking-tight md:text-5xl">
        News &amp; Articles
      </h1>
      <ul className="divide-line border-line mt-10 divide-y border-y">
        {articles.map((article) => (
          <li key={article.address} className="grid gap-6 py-8 md:grid-cols-[2fr_1fr] md:gap-12">
            <div>
              <p className="text-muted flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  <time dateTime={article.date}>{dayOf(article)}</time>
                  {article.author && ` · ${article.author}`}
                </span>
                {!article.approval && <Draft />}
              </p>
              <h2 className="font-display mt-2 text-2xl leading-tight font-bold text-pretty">
                <a
                  href={articlePath(article)}
                  className="hover:text-indigo underline-offset-4 hover:underline"
                >
                  {article.title}
                </a>
              </h2>
              <p className="mt-3 max-w-prose text-pretty">{article.excerpt}</p>
            </div>
            <div className="max-md:order-first">
              <Picture
                path={`/images/news/${article.picture.file}`}
                width={article.picture.width}
                height={article.picture.height}
                alt={article.picture.alt}
                sizes="(min-width: 768px) 380px, 100vw"
                className="md:max-h-64 md:object-contain md:object-top"
              />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
