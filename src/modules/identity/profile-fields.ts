import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  birthdayField,
  countries,
  linkedinField,
  optionalPhoneField,
  optionalText,
} from '@/modules/membership';

/** The 36 states and the capital territory. */
export const nigerianStates = [
  'Abia',
  'Adamawa',
  'Akwa Ibom',
  'Anambra',
  'Bauchi',
  'Bayelsa',
  'Benue',
  'Borno',
  'Cross River',
  'Delta',
  'Ebonyi',
  'Edo',
  'Ekiti',
  'Enugu',
  'Federal Capital Territory',
  'Gombe',
  'Imo',
  'Jigawa',
  'Kaduna',
  'Kano',
  'Katsina',
  'Kebbi',
  'Kogi',
  'Kwara',
  'Lagos',
  'Nasarawa',
  'Niger',
  'Ogun',
  'Ondo',
  'Osun',
  'Oyo',
  'Plateau',
  'Rivers',
  'Sokoto',
  'Taraba',
  'Yobe',
  'Zamfara',
] as const;

export const biographyLimit = 1500;
/** Keeps line breaks. Drops characters that are invisible or reverse the text. */
const biography = z.preprocess(
  (value) =>
    typeof value === 'string'
      ? value
          .normalize('NFC')
          .replace(/\r\n?/g, '\n')
          .replace(/(?![\n\u200c\u200d])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
          .replace(/[^\S\n]+/g, ' ')
          .replace(/ ?\n ?/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim()
      : '',
  z.string().max(biographyLimit, `Use ${biographyLimit} characters or fewer.`),
);
const tick = z
  .unknown()
  .optional()
  .transform((value) => value === 'on');

/** PROVISIONAL (D05). Everything a member may change alone. Anything else that is sent is dropped. */
const schema = z
  .object({
    biography,
    coachingNiche: optionalText(200),
    linkedinUrl: linkedinField,
    phone: optionalPhoneField,
    city: optionalText(80),
    region: optionalText(80),
    country: z.preprocess(
      (value) => value ?? '',
      z
        .string('Choose your country.')
        .refine(
          (value) => value === '' || countries.some(([code]) => code === value),
          'Choose your country.',
        ),
    ),
    birthday: birthdayField,
    showInDirectory: tick,
    showEmail: tick,
    showPhone: tick,
  })
  .superRefine(({ country, region }, ctx) => {
    if (country === 'NG' && region && !nigerianStates.some((state) => state === region))
      ctx.addIssue({
        code: 'custom',
        path: ['region'],
        message: 'Enter a state of Nigeria, such as Lagos, or Federal Capital Territory.',
      });
  });

export type ProfileFields = z.infer<typeof schema>;
export type ProfileErrors = Partial<Record<keyof ProfileFields, string>>;

/** "lagos state" and "FCT" are how people write it. */
function tidyState(input: Record<string, unknown>) {
  if (input.country !== 'NG' || typeof input.region !== 'string') return input;
  const wanted = input.region
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/ state$/, '');
  const known = ['fct', 'abuja'].includes(wanted)
    ? 'Federal Capital Territory'
    : nigerianStates.find((state) => state.toLowerCase() === wanted);
  return known ? { ...input, region: known } : input;
}

export function readProfile(
  input: Record<string, unknown>,
): { ok: true; fields: ProfileFields } | { ok: false; errors: ProfileErrors } {
  const result = schema.safeParse(tidyState(input));
  if (result.success) return { ok: true, fields: result.data };
  const errors: ProfileErrors = {};
  for (const issue of result.error.issues)
    errors[issue.path[0] as keyof ProfileFields] ??= issue.message;
  return { ok: false, errors };
}

/** Changes whenever a field does, so that an old window cannot save over a newer one. */
export const versionOfProfile = (fields: ProfileFields) =>
  createHash('sha256')
    .update(JSON.stringify(Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1))))
    .digest('base64url')
    .slice(0, 16);

export type ProfileTask = { field: string; label: string };

/** What is still missing. Suggestions only: nothing is required, and nothing is filled in for the member. */
export function profileTasks(
  fields: ProfileFields,
  more: { hasPhoto: boolean; hasGlobalId: boolean },
): ProfileTask[] {
  const tasks: [missing: boolean, field: string, label: string][] = [
    [!more.hasPhoto, 'photo', 'Add a photo'],
    [!fields.biography, 'biography', 'Write a short biography'],
    [!fields.coachingNiche, 'coachingNiche', 'Say what kind of coaching you do'],
    [!fields.linkedinUrl, 'linkedinUrl', 'Add your LinkedIn profile'],
    [!fields.phone, 'phone', 'Add your phone number'],
    [!fields.city, 'city', 'Add your city or town'],
    [!fields.region, 'region', 'Add your state or region'],
    [!fields.country, 'country', 'Choose your country'],
    [!more.hasGlobalId, 'corrections', 'Send your ICF Global ID, if you have one'],
  ];
  return tasks.flatMap(([missing, field, label]) => (missing ? [{ field, label }] : []));
}
