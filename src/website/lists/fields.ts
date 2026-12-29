import { z } from 'zod';
import { isEmpty, longest, schemaOf as schemaOfWords } from '../pages/fields';
import { readLink } from '../pages/links';
import { longestArticle, richText, richTextOf } from '../pages/rich';
import type { ListField, Value } from './values';

const line = z.string().transform((value) => value.replace(/\s+/g, ' ').trim());
const empty = z.literal('');

/** Prices are whole naira, kept in kobo as a row of digits, because JSON has no exact large numbers. */
export const highestPrice = 100_000_000n;
const price = line
  .pipe(z.string().regex(/^[1-9]\d{2,10}$/))
  .refine((kobo) => kobo.endsWith('00') && BigInt(kobo) <= highestPrice * 100n);

const article = richTextOf(longestArticle);

export function schemaOf(field: ListField): z.ZodType<Value> {
  switch (field.kind) {
    case 'line':
    case 'text':
    case 'day':
      return schemaOfWords({ kind: field.kind, part: '', label: '', original: '' });
    case 'rich':
      return field.long ? article : richText;
    case 'year':
      return line.pipe(z.union([empty, z.string().regex(/^20\d\d$/)]));
    case 'price':
      return z.union([line.pipe(empty), price]);
    case 'choice':
      return z.string().refine((value) => value === '' || field.options.includes(value));
    case 'picture':
      return z
        .string()
        .regex(/^([a-z0-9]+(-[a-z0-9]+)*(\/|$))*$/)
        .max(200);
    case 'link':
      return line.transform((typed, context) => {
        if (!typed) return '';
        const read = readLink(typed);
        if (read && (!field.outside || read.startsWith('https:'))) return read;
        context.addIssue({ code: 'custom', message: 'link' });
        return z.NEVER;
      });
  }
}

export const blankOf = ({ kind }: ListField): Value =>
  kind === 'rich' ? { type: 'doc', content: [{ type: 'paragraph' }] } : '';
export { isEmpty, longest };
