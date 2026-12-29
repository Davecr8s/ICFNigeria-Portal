import type { Approval } from '@/app/legal';
import type { Block, Doc } from '../pages/rich';
import type { Picture } from '../pictures/pictures';

/** A paragraph, a heading inside the article, a list or a quotation. */
export type ArticlePart = string | { heading: string } | { list: string[] } | { quote: string };

/** As on the earlier website, where the first was called "Articles". */
export const categories = ['Chapter news', 'Member contributions'] as const;
export type Category = (typeof categories)[number];

export type Article = {
  /** The last part of its address. For older articles the same as on the earlier website. */
  address: string;
  title: string;
  category: Category;
  /** Day of publication, as 2026-12-24. */
  date: string;
  /** Only where the article or its earlier address names the person. */
  author?: string;
  /** Words from the article itself. */
  excerpt: string;
  /** The start of the file names in `public/images/news`, and the size of the larger copy. */
  picture: { file: string; width: number; height: number; alt: string };
  /** Where the words were published first. */
  source?: string;
  /** Null until ICF Nigeria approved the words and the picture in writing. Until then production does not show it. */
  approval: Approval;
  body: ArticlePart[];
};

/** An article as pages show it, whoever wrote it down: the project, or the super admin in the dashboard. */
export type ShownArticle = Pick<
  Article,
  'address' | 'title' | 'date' | 'author' | 'excerpt' | 'approval'
> & {
  category: string;
  picture?: Picture;
  alt: string;
  body: Doc;
};

const words = (text: string): Block => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});
export const docOfParts = (parts: ArticlePart[]): Doc => ({
  type: 'doc',
  content: parts.map((part): Block => {
    if (typeof part === 'string') return words(part);
    if ('heading' in part)
      return {
        type: 'heading',
        attrs: { level: 3 },
        content: [{ type: 'text', text: part.heading }],
      };
    if ('quote' in part) return { type: 'blockquote', content: [words(part.quote)] };
    return {
      type: 'bulletList',
      content: part.list.map((item) => ({ type: 'listItem', content: [words(item)] })),
    };
  }),
});
