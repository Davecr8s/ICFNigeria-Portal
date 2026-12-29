import { z } from 'zod';
import { readLink } from './links';

/** Text with the few kinds of formatting that the website allows. Tiptap reads and writes the same shape. */
export type Mark =
  { type: 'bold' } | { type: 'italic' } | { type: 'link'; attrs: { href: string } };
export type Inline = { type: 'text'; text: string; marks?: Mark[] } | { type: 'hardBreak' };
export type Item = { type: 'listItem'; content: Block[] };
export type Block =
  | { type: 'paragraph'; content?: Inline[] }
  | { type: 'heading'; attrs: { level: 3 | 4 }; content?: Inline[] }
  | { type: 'bulletList' | 'orderedList'; content: Item[] }
  | { type: 'blockquote'; content: Block[] };
export type Doc = { type: 'doc'; content: Block[] };

export const longestText = 10_000;
export const longestArticle = 40_000;
const deepest = 40;

/** Signs that nobody can see, and halves of signs, which the database refuses. */
export const withoutHidden = (text: string) =>
  text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|\p{Surrogate}/gu, '');

const link = z.string().transform((href, context) => {
  const read = readLink(href);
  if (read) return read;
  context.addIssue({ code: 'custom', message: 'link' });
  return z.NEVER;
});
const mark = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bold') }),
  z.object({ type: z.literal('italic') }),
  z.object({ type: z.literal('link'), attrs: z.object({ href: link }) }),
]);
const inline = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('text'),
    text: z.string().transform(withoutHidden),
    marks: z.array(mark).max(3).optional(),
  }),
  z.object({ type: z.literal('hardBreak') }),
]);
const inlines = z.array(inline).max(500).optional();
const block: z.ZodType<Block> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('paragraph'), content: inlines }),
    z.object({
      type: z.literal('heading'),
      // The page has its own headings above these.
      attrs: z.object({ level: z.union([z.literal(3), z.literal(4)]) }),
      content: inlines,
    }),
    z.object({ type: z.literal('bulletList'), content: items }),
    z.object({ type: z.literal('orderedList'), content: items }),
    z.object({ type: z.literal('blockquote'), content: blocks }),
  ]),
);
const blocks = z.array(block).min(1).max(200);
const items = z
  .array(z.object({ type: z.literal('listItem'), content: blocks }))
  .min(1)
  .max(200);

const tooDeep = (value: unknown, left = deepest): boolean =>
  typeof value === 'object' &&
  value !== null &&
  (left === 0 || Object.values(value).some((one) => tooDeep(one, left - 1)));

/** Keeps only what is named here. An unknown kind of content is refused, and an unknown detail is dropped. */
export const richTextOf = (most: number) =>
  z
    .unknown()
    .refine((value) => !tooDeep(value), 'deep')
    .pipe(z.object({ type: z.literal('doc'), content: blocks }))
    .refine((doc) => textOf(doc).length <= most, 'long');
export const richText = richTextOf(longestText);

/** One paragraph for each text, with nothing marked. */
export const docOf = (texts: readonly string[]): Doc => ({
  type: 'doc',
  content: texts.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
});

const wordsOf = (content: Inline[] = []) =>
  content.map((one) => (one.type === 'text' ? one.text : ' ')).join('');
const textsIn = (content: (Block | Item)[]): string[] =>
  content.flatMap((one) =>
    one.type === 'paragraph' || one.type === 'heading'
      ? [wordsOf(one.content)]
      : textsIn(one.content),
  );
/** The words alone, one for each paragraph, for search. */
export const textsOf = (doc: Doc) => textsIn(doc.content).filter((text) => text.trim());
export const textOf = (doc: Doc) => textsOf(doc).join('\n');

/** Every address that a text leads to. */
export const linksOf = (doc: Doc): string[] => {
  const inBlocks = (content: (Block | Item)[]): string[] =>
    content.flatMap((one) =>
      one.type === 'paragraph' || one.type === 'heading'
        ? (one.content ?? []).flatMap((part) =>
            part.type === 'text'
              ? (part.marks ?? []).flatMap((mark) =>
                  mark.type === 'link' ? [mark.attrs.href] : [],
                )
              : [],
          )
        : inBlocks(one.content),
    );
  return inBlocks(doc.content);
};
