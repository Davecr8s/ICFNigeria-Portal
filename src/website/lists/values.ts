import type { Doc } from '../pages/rich';

type About = {
  label: string;
  hint?: string;
  /** May stay empty. The page then leaves it out. */
  optional?: true;
  /** Fields with the same word belong together: all of them have words, or none. */
  group?: string;
};
export type ListField = About &
  (
    | { kind: 'line' | 'text' | 'year' | 'price' | 'day' }
    /** `long` is for a whole article. */
    | { kind: 'rich'; long?: true }
    /** `outside` allows only addresses of other websites. */
    | { kind: 'link'; outside?: true }
    | { kind: 'choice'; options: readonly string[] }
    /** `least` is the width in pixels that this place needs to look sharp. `words` is the field that describes it. */
    | { kind: 'picture'; least: number; words?: string }
  );
export type Value = string | Doc;

/** What somebody typed as naira, in kobo. Anything else stays as it is, and the check refuses it. */
export function koboOf(typed: string) {
  const naira = typed.replace(/[₦,\s]/g, '').replace(/\.00?$/, '');
  if (!naira) return '';
  return /^\d+$/.test(naira) ? `${BigInt(naira)}00` : typed;
}
/** For the box in the editor. */
export const nairaOf = (kobo: string) => (/^\d+00$/.test(kobo) ? kobo.slice(0, -2) : kobo);
