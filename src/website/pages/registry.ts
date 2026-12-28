import { about } from '../about/words';
import { directory } from '../directory/words';
import { coachingWeek } from '../home/coaching-week-words';
import { impact, introduction } from '../home/words';
import { isEmpty, day, line, pair, rich, schemaOf, text, type PageField } from './fields';
import { faqsMore, contactMore, leadershipWords, shopIntroduction } from './introductions';
import type { Doc } from './rich';

type EditablePage = { label: string; address: string; fields: Record<string, PageField> };

const optional = { optional: true } as const;
const portalFact =
  'This describes what the portal does. Change the wording, but not the meaning, unless the portal changes too.';

/**
 * Every page whose words the super admin can edit, with the words it has until something is published. To add a place,
 * add a line here and use it in the page. The name of a field is stored with each version, so never change one.
 */
export const pages = {
  home: {
    label: 'Homepage',
    address: '/',
    fields: {
      welcomeLabel: line('Welcome', 'Words on the photograph', introduction.label),
      welcomeHeading: line('Welcome', 'Heading', introduction.heading),
      welcomeLead: text('Welcome', 'Opening, in larger letters', introduction.text[0]),
      welcomeText: rich('Welcome', 'Text', [introduction.text[1]]),
      impactHeading: line('Our Impact', 'Heading', impact.heading),
      impactLead: text('Our Impact', 'Opening, in larger letters', impact.text[0]),
      impactText: rich('Our Impact', 'Text', [impact.text[1]]),
      ...pair('area1', 'Our Impact', 'First area', impact.areas[0]),
      ...pair('area2', 'Our Impact', 'Second area', impact.areas[1]),
      ...pair('area3', 'Our Impact', 'Third area', impact.areas[2]),
    },
  },
  about: {
    label: 'About ICF Nigeria',
    address: '/about',
    fields: {
      whoHeading: line('Who we are', 'Heading', about.who.heading),
      whoLead: text('Who we are', 'Opening, in larger letters', about.who.lead, {
        hint: 'Search engines show this too.',
      }),
      whoText: rich('Who we are', 'Text', about.who.text),
      whoMore: line('Who we are', 'Link to the article on the anniversary', about.who.more.label, {
        ...optional,
        hint: 'Leave it empty to leave the link out.',
      }),
      vision: text('Vision and mission', 'Our vision', about.statements[0][1]),
      mission: text('Vision and mission', 'Our mission', about.statements[1][1]),
      purposeHeading: line('What we are here for', 'Heading', about.purpose.heading),
      purposeText: rich('What we are here for', 'Text', [about.purpose.text]),
      offersHeading: line('What the chapter offers', 'Heading', about.offers.heading),
      ...pair('offer1', 'What the chapter offers', 'Offer 1', about.offers.items[0]),
      ...pair('offer2', 'What the chapter offers', 'Offer 2', about.offers.items[1], optional),
      ...pair('offer3', 'What the chapter offers', 'Offer 3', about.offers.items[2], optional),
      ...pair('offer4', 'What the chapter offers', 'Offer 4', about.offers.items[3], optional),
      ...pair('offer5', 'What the chapter offers', 'Offer 5', about.offers.items[4], optional),
      globalHeading: line('Part of a global profession', 'Heading', about.global.heading),
      globalText: rich('Part of a global profession', 'Text', about.global.text),
      ethicsHeading: line('Coaching ethics', 'Heading', about.ethics.heading),
      ethicsText: rich('Coaching ethics', 'Text', [about.ethics.text]),
      valueHeading: line('Why coaches join', 'Heading', about.value.heading),
      valueText: rich('Why coaches join', 'Text', [about.value.text]),
    },
  },
  directory: {
    label: 'Membership Directory',
    address: '/membership-directory',
    fields: {
      heading: line('Main text', 'Heading', directory.heading),
      lead: text('Main text', 'Opening', directory.lead),
      text: rich('Main text', 'Text', [directory.text], { hint: portalFact }),
      shownHeading: line('You decide', 'Heading', directory.shown.heading),
      shownText: rich('You decide', 'Text', [directory.shown.text], { hint: portalFact }),
      joinHeading: line('Not a member yet', 'Heading', directory.join.heading),
      joinText: rich('Not a member yet', 'Text', [directory.join.text]),
      coachHeading: line('Looking for a coach', 'Heading', directory.coach.heading),
      coachText: rich('Looking for a coach', 'Text', [directory.coach.text]),
    },
  },
  coachingWeek: {
    label: 'International Coaching Week',
    address: '/international-coaching-week',
    fields: {
      text: text('Introduction', 'Opening', coachingWeek.text, {
        hint: 'The homepage and search engines show this too.',
      }),
      conferenceName: line('Conference', 'Name', coachingWeek.when.name, {
        ...optional,
        group: 'conference',
        hint: 'The homepage shows this too. Empty all three to leave the conference out.',
      }),
      conferenceDay: day('Conference', 'Day', coachingWeek.when.day, {
        ...optional,
        group: 'conference',
        hint: 'Only a day that ICF Nigeria has confirmed.',
      }),
      conferencePlace: line('Conference', 'Place', coachingWeek.when.place, {
        ...optional,
        group: 'conference',
      }),
      news: rich('Programme', 'Text', [coachingWeek.news], optional),
    },
  },
  leadership: {
    label: 'Leadership',
    address: '/leadership',
    fields: {
      introduction: text('Introduction', 'Text', leadershipWords.introduction),
      closing: line('End of the page', 'Words above the button', leadershipWords.closing),
    },
  },
  shop: {
    label: 'Shop',
    address: '/shop',
    fields: { introduction: text('Introduction', 'Text', shopIntroduction) },
  },
  contact: {
    label: 'Contact Us',
    address: '/contact',
    fields: {
      moreHeading: line('Questions about membership', 'Heading', contactMore.heading),
      moreText: rich('Questions about membership', 'Text', [contactMore.text]),
    },
  },
  faqs: {
    label: 'Frequently Asked Questions',
    address: '/faqs',
    fields: {
      moreHeading: line('End of the page', 'Heading', faqsMore.heading),
      moreText: rich('End of the page', 'Text', [faqsMore.text]),
    },
  },
} as const satisfies Record<string, EditablePage>;

export type PageId = keyof typeof pages;
export type WordsOf<Id extends PageId> = {
  -readonly [Key in keyof (typeof pages)[Id]['fields']]: (typeof pages)[Id]['fields'][Key] extends {
    kind: 'rich';
  }
    ? Doc
    : string;
};
export type AllWords = { [Id in PageId]: WordsOf<Id> };
export type StoredWords = Record<string, string | Doc>;

export const pageIds = Object.keys(pages) as PageId[];
export const isPageId = (value: unknown): value is PageId =>
  typeof value === 'string' && Object.hasOwn(pages, value);
export const fieldsOf = (id: PageId): [string, PageField][] => Object.entries(pages[id].fields);

/** Words that do not fit their field. */
export class WordsError extends Error {
  constructor(
    readonly field: string,
    readonly problem: 'link' | 'long' | 'number' | 'invalid',
  ) {
    super(problem);
    this.name = 'WordsError';
  }
}

/** Checks every field. A field that is not there gets its first words, as when a new place was added to a page. */
export function readWords<Id extends PageId>(id: Id, stored: unknown): WordsOf<Id> {
  if (typeof stored !== 'object' || stored === null) throw new WordsError('', 'invalid');
  const words: StoredWords = {};
  for (const [key, field] of fieldsOf(id)) {
    if (!Object.hasOwn(stored, key)) {
      words[key] = field.original;
      continue;
    }
    const read = schemaOf(field).safeParse((stored as Record<string, unknown>)[key]);
    if (!read.success) {
      const problem = JSON.stringify(read.error.issues).match(/"message":"(link|long)"/)?.[1];
      throw new WordsError(key, (problem as 'link' | 'long' | undefined) ?? 'invalid');
    }
    words[key] = read.data;
  }
  return words as WordsOf<Id>;
}
export const originalWords = <Id extends PageId>(id: Id) => readWords(id, {});
export const allOriginals = () =>
  Object.fromEntries(pageIds.map((id) => [id, originalWords(id)])) as AllWords;

/** The fields that still need words. Of fields that belong together, one with words asks for the others. */
export const fieldsMissing = (
  fields: [string, { optional?: true; group?: string }][],
  filled: (key: string) => boolean,
) =>
  fields
    .filter(
      ([key, { optional, group }]) =>
        !filled(key) &&
        (!optional ||
          (group !== undefined &&
            fields.some(([other, field]) => field.group === group && filled(other)))),
    )
    .map(([key]) => key);

/** What still has to be filled in before visitors may see the page. */
export const missingIn = (id: PageId, words: StoredWords): string[] =>
  fieldsMissing(fieldsOf(id), (key) => !isEmpty(words[key]!));
