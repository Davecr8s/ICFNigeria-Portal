import { z } from 'zod';

/**
 * PROVISIONAL field list: ICF Nigeria has not decided which fields are required (D05). Change it here
 * and in the form. Stored answers do not need to be rebuilt.
 */
export const steps = ['about', 'coaching', 'documents', 'review'] as const;
export type Step = (typeof steps)[number];
export type AnswerStep = 'about' | 'coaching';

export const credentials = {
  none: 'None',
  ACC: 'Associate Certified Coach (ACC)',
  PCC: 'Professional Certified Coach (PCC)',
  MCC: 'Master Certified Coach (MCC)',
} as const;

const regions =
  'AD AE AF AG AI AL AM AO AR AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW'.split(
    ' ',
  );
const regionNames = new Intl.DisplayNames(['en-GB'], { type: 'region' });
export const countryName = (code: string) =>
  regions.includes(code) ? (regionNames.of(code) ?? code) : code;
/** Nigeria first, then by name. */
export const countries: readonly (readonly [code: string, name: string])[] = regions
  .map((code) => [code, countryName(code)] as const)
  .sort(([a, x], [b, y]) => Number(b === 'NG') - Number(a === 'NG') || x.localeCompare(y, 'en'));

/** Keeps every alphabet. Drops characters that are invisible or reverse the text. */
const tidy = (value: unknown) =>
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
const text = (max: number, missing: string) =>
  z.preprocess(tidy, z.string().min(1, missing).max(max, `Use ${max} characters or fewer.`));
export const optionalText = (max: number) =>
  z.preprocess(tidy, z.string().max(max, `Use ${max} characters or fewer.`));

/** Returns the number in international form, such as +2348031234567, or null. */
export function readPhone(value: string): string | null {
  let digits = value.replace(/[\s().\-\u2010-\u2015]/g, '');
  if (digits.startsWith('00')) digits = `+${digits.slice(2)}`;
  if (/^0[789]\d{9}$/.test(digits)) digits = `+234${digits.slice(1)}`;
  digits = digits.replace(/^\+2340(?=[789]\d{9}$)/, '+234');
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/** Returns a plain profile address, or null for anything that is not a LinkedIn profile. */
export function readLinkedIn(value: string): string | null {
  const url = URL.parse(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  if (!url || url.username || url.password || url.port) return null;
  if (!/^([a-z]{2,3}\.)?linkedin\.com$/.test(url.hostname)) return null;
  const profile = /^\/in\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  return profile ? `https://www.linkedin.com/in/${profile.toLowerCase()}` : null;
}

const asPhone = (value: string, ctx: z.RefinementCtx) => {
  const number = value && readPhone(value);
  if (number || !value) return value && number!;
  ctx.addIssue({
    code: 'custom',
    message: 'Enter the number with its country code, such as +234 803 000 0000.',
  });
  return z.NEVER;
};
const phone = text(40, 'Enter your phone number.').transform(asPhone);
/** Empty, or a number in international form. */
export const optionalPhoneField = optionalText(40).transform(asPhone);
export const birthdayField = optionalText(10).refine(
  (value) =>
    value === '' ||
    (z.iso.date().safeParse(value).success &&
      value >= '1900-01-01' &&
      value < new Date().toISOString().slice(0, 10)),
  'Enter a real date in the past, or leave this empty.',
);

export const linkedinField = optionalText(300).transform((value, ctx) => {
  if (!value) return '';
  const profile = readLinkedIn(value);
  if (profile) return profile;
  ctx.addIssue({
    code: 'custom',
    message: 'Enter your profile address, such as linkedin.com/in/your-name.',
  });
  return z.NEVER;
});
export const nameField = text(120, 'Enter your full name.').refine(
  (value) => /\p{L}/u.test(value),
  'Enter your full name.',
);

export const answerSchemas = {
  about: z.object({
    fullName: nameField,
    otherNames: optionalText(200),
    phone,
    city: text(80, 'Enter your city or town.'),
    country: z.enum(regions as [string, ...string[]], 'Choose your country.'),
    birthday: birthdayField,
  }),
  coaching: z.object({
    credential: z.enum(Object.keys(credentials) as (keyof typeof credentials)[], {
      error: 'Choose a credential, or None.',
    }),
    globalMember: z.enum(['yes', 'no'], 'Choose yes or no.'),
    globalId: optionalText(40)
      .transform((value) => value.toUpperCase())
      .refine(
        (value) => value === '' || /^[A-Z0-9][A-Z0-9-]*$/.test(value),
        'Use only letters, numbers and hyphens.',
      ),
    niche: optionalText(200),
    linkedin: linkedinField,
  }),
} as const;

export type Answers = Record<string, string>;
export type FieldErrors = Record<string, string>;

/** Checks one step. Unknown fields are ignored, never stored. */
export function readAnswers(
  step: AnswerStep,
  input: unknown,
): { ok: true; answers: Answers } | { ok: false; errors: FieldErrors } {
  const result = answerSchemas[step].safeParse(input);
  if (result.success) return { ok: true, answers: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { ok: false, errors };
}

/** The steps that still need something. The stored answers are checked again, whatever was checked before. */
export const incompleteSteps = (answers: Answers): AnswerStep[] =>
  (['about', 'coaching'] as const).filter((step) => !readAnswers(step, answers).ok);

/** A claim needs one document that supports it. */
export const needsDocument = (answers: Answers) =>
  answers.globalMember === 'yes' || (answers.credential ?? 'none') !== 'none';

export const documentKinds = {
  credential: 'ICF credential',
  global: 'ICF Global membership',
  other: 'Something else',
} as const;
export type DocumentKind = keyof typeof documentKinds;
export const documentLimit = 5;

/** The words the applicant agrees to. DRAFT until ICF Nigeria approves them. Change the version with them. */
export const declarationWords = {
  accurate: { wording: 'draft-1', text: 'The details I have given are true and complete.' },
  global_check: {
    wording: 'draft-1',
    text: 'ICF Nigeria may check my credential and membership with ICF Global.',
  },
  privacy_notice: { wording: null, text: 'I have read the privacy notice.' },
} as const;
