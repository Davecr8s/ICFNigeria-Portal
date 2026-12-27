import { z } from 'zod';

/** Keeps every alphabet. Drops characters that are invisible or reverse the text. */
export const tidy = (value: unknown) =>
  typeof value === 'string'
    ? value
        .normalize('NFC')
        .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (character) =>
          // Needed inside words in some scripts.
          character === '\u200c' || character === '\u200d' ? character : ' ',
        )
        .replace(/\s+/g, ' ')
        .trim()
    : '';

/** One rule for a full name, wherever a person types it. */
export const nameField = z.preprocess(
  tidy,
  z
    .string()
    .min(1, 'Enter your full name.')
    .max(120, 'Use 120 characters or fewer.')
    .refine((value) => /\p{L}/u.test(value), 'Enter your full name.'),
);
