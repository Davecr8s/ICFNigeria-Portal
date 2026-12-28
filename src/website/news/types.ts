import type { Approval } from '@/app/legal';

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
