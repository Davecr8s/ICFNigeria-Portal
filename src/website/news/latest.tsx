import { Icon } from '@/ui/icons';
import { Draft } from '../draft';
import { Picture } from '../picture';
import { articlePath, dayOf, newsPath } from './articles';
import type { Article } from './types';

/** The newest article with its picture, and three more as a list. */
export function LatestNews({ articles: [newest, ...older] }: { articles: Article[] }) {
  if (!newest) return null;
  const { picture } = newest;
  return (
    <section id="news" aria-labelledby="news-heading">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2
          id="news-heading"
          className="font-display text-4xl leading-none font-black tracking-tight md:text-5xl"
        >
          News &amp; Articles
        </h2>
        {!newest.approval && <Draft />}
      </div>
      <article className="mt-8 md:mt-10">
        <Picture
          path={`/images/news/${picture.file}`}
          width={picture.width}
          height={picture.height}
          alt={picture.alt}
          sizes="(min-width: 1280px) 670px, (min-width: 1024px) 55vw, 100vw"
        />
        <p className="text-muted mt-5">
          <time dateTime={newest.date}>{dayOf(newest)}</time>
          {newest.author && ` · ${newest.author}`}
        </p>
        <h3 className="font-display mt-2 text-2xl leading-tight font-bold text-pretty md:text-3xl">
          {newest.title}
        </h3>
        <p className="mt-3 max-w-prose text-pretty">{newest.excerpt}</p>
        <a
          href={articlePath(newest)}
          aria-label={`Read more: ${newest.title}`}
          className="text-indigo hover:text-indigo-dark mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        >
          Read More
        </a>
      </article>
      {older.length > 0 && (
        <ul className="divide-line border-line mt-6 divide-y border-y">
          {older.slice(0, 3).map((article) => (
            <li key={article.address}>
              <a
                href={articlePath(article)}
                className="group grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[10rem_1fr]"
              >
                <time dateTime={article.date} className="text-muted">
                  {dayOf(article)}
                </time>
                <span className="group-hover:text-indigo font-semibold text-pretty underline-offset-4 group-hover:underline">
                  {article.title}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <a
        href={newsPath}
        className="text-indigo hover:text-indigo-dark mt-4 inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"
      >
        View All Articles
        <Icon name="right" />
      </a>
    </section>
  );
}
