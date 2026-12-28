import { categories, type Article, type Category } from './types';

export const perPage = 6;
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase();
const everything = ({ title, excerpt, author = '', body }: Article) =>
  plain(
    [
      title,
      excerpt,
      author,
      ...body.map((part) =>
        typeof part === 'string'
          ? part
          : 'list' in part
            ? part.list.join(' ')
            : 'heading' in part
              ? part.heading
              : part.quote,
      ),
    ].join(' '),
  );

export type NewsFilter = { category?: Category; words: string; page: number };
type Query = Record<string, string | string[] | undefined>;

/** Reads the filter from the address of the page. What is not understood is left out. */
export function readFilter(query: Query): NewsFilter {
  const one = (name: string) => (typeof query[name] === 'string' ? (query[name] as string) : '');
  const page = /^\d{1,4}$/.test(one('page')) ? Number(one('page')) : 1;
  return {
    category: categories.find((category) => category === one('category')),
    words: one('words').trim().slice(0, 80),
    page: Math.max(1, page),
  };
}

export function hrefOf(path: string, { category, words, page }: NewsFilter) {
  const query = new URLSearchParams();
  if (category) query.set('category', category);
  if (words) query.set('words', words);
  if (page > 1) query.set('page', String(page));
  return query.size ? `${path}?${query}` : path;
}

/** One page of the articles that fit, in the order given. A page that does not exist becomes the last one. */
export function listArticles(all: Article[], { category, words, page }: NewsFilter) {
  const wanted = plain(words).split(/\s+/).filter(Boolean);
  const found = all.filter(
    (article) =>
      (!category || article.category === category) &&
      wanted.every((word) => everything(article).includes(word)),
  );
  const pages = Math.max(1, Math.ceil(found.length / perPage));
  const at = Math.min(page, pages);
  return {
    total: found.length,
    pages,
    page: at,
    articles: found.slice((at - 1) * perPage, at * perPage),
  };
}

/** Of the same category first, each group in the order given. */
export const relatedTo = (article: Article, all: Article[], most = 3) =>
  [
    ...all.filter((one) => one.category === article.category),
    ...all.filter((one) => one.category !== article.category),
  ]
    .filter((one) => one.address !== article.address)
    .slice(0, most);
