import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getEnv } from '@/platform/config/env';
import { Icon } from '@/ui/icons';
import { Draft } from '@/website/draft';
import { dayOf, newsPath, publishedArticles } from '@/website/news/articles';
import { Picture } from '@/website/picture';

type Props = { params: Promise<{ address: string }> };

async function find({ params }: Props) {
  const { address } = await params;
  return publishedArticles(getEnv()).find((article) => article.address === address);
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
  const { picture } = article;
  return (
    <article className="mx-auto max-w-3xl">
      <a
        href={newsPath}
        className="text-indigo hover:text-indigo-dark inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"
      >
        <Icon name="left" />
        News &amp; Articles
      </a>
      <h1 className="font-display mt-4 text-3xl leading-tight font-black tracking-tight text-pretty md:text-5xl md:leading-none">
        {article.title}
      </h1>
      <p className="text-muted mt-5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>
          <time dateTime={article.date}>{dayOf(article)}</time>
          {article.author && ` · ${article.author}`}
        </span>
        {!article.approval && <Draft />}
      </p>
      <Picture
        path={`/images/news/${picture.file}`}
        width={picture.width}
        height={picture.height}
        alt={picture.alt}
        sizes="(min-width: 860px) 768px, 100vw"
        className="mt-8"
        eager
      />
      <div className="mt-8 grid gap-5 text-lg leading-relaxed wrap-anywhere">
        {article.body.map((part, at) => {
          if (typeof part === 'string') return <p key={at}>{part}</p>;
          if ('heading' in part)
            return (
              <h2 key={at} className="font-display mt-4 text-2xl leading-tight font-bold">
                {part.heading}
              </h2>
            );
          if ('quote' in part)
            return (
              <blockquote key={at} className="font-display text-2xl leading-snug font-bold">
                {part.quote}
              </blockquote>
            );
          return (
            <ul key={at} className="grid list-disc gap-3 pl-6">
              {part.list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          );
        })}
      </div>
    </article>
  );
}
