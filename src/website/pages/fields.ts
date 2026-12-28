import { z } from 'zod';
import { docOf, richText, textOf, withoutHidden, type Doc } from './rich';

type About = {
  /** The part of the page it stands in. */
  part: string;
  label: string;
  hint?: string;
  /** May stay empty. The page then leaves it out. */
  optional?: true;
  /** Fields with the same word belong together: all of them have words, or none. */
  group?: string;
};
/** `line` is one short line, `text` one longer paragraph without formatting, `day` a date. */
export type PlainField = About & { kind: 'line' | 'text' | 'day'; original: string };
/** Text with paragraphs, headings, lists, quotes and links. */
export type RichField = About & { kind: 'rich'; original: Doc };
export type PageField = PlainField | RichField;

type More = Partial<Pick<About, 'hint' | 'optional' | 'group'>>;
const plain =
  (kind: PlainField['kind']) =>
  (part: string, label: string, original: string, more: More = {}): PlainField => ({
    kind,
    part,
    label,
    original,
    ...more,
  });
export const line = plain('line');
export const text = plain('text');
export const day = plain('day');
export const rich = (
  part: string,
  label: string,
  original: readonly string[],
  more: More = {},
): RichField => ({ kind: 'rich', part, label, original: docOf(original), ...more });

/** A name with a few words about it, such as one of the offers. */
export const pair = <const Key extends string>(
  key: Key,
  part: string,
  label: string,
  [name, words]: readonly [string, string],
  more: Pick<More, 'optional'> = {},
) =>
  ({
    [`${key}Name`]: line(part, `${label}: name`, name, { ...more, group: key }),
    [`${key}Words`]: text(part, `${label}: words`, words, { ...more, group: key }),
  }) as Record<`${Key}Name` | `${Key}Words`, PlainField>;

export const longest = { line: 160, text: 1500, day: 10 } as const;

const schemas = {
  line: z
    .string()
    .transform((value) => withoutHidden(value).replace(/\s+/g, ' ').trim())
    .refine((value) => value.length <= longest.line, 'long'),
  text: z
    .string()
    .transform((value) => withoutHidden(value).replace(/\s+/g, ' ').trim())
    .refine((value) => value.length <= longest.text, 'long'),
  day: z.union([z.literal(''), z.iso.date()]),
  rich: richText,
};
export const schemaOf = ({ kind }: PageField): z.ZodType<string | Doc> => schemas[kind];
export const isEmpty = (value: string | Doc) =>
  (typeof value === 'string' ? value : textOf(value)).trim() === '';
