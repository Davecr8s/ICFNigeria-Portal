import { questionGroups } from '../faqs/questions';
import { heroSlides } from '../hero/slides';
import { leaders } from '../leadership/leaders';
import { fieldsMissing, WordsError } from '../pages/registry';
import { docOf, linksOf } from '../pages/rich';
import { partners, partnerYear } from '../partners/partners';
import { products } from '../shop/products';
import { blankOf, isEmpty, schemaOf } from './fields';
import { isPieceId, kindOf, kinds, ownPiece, type PieceId } from './pieces';
import type { ListField, Value } from './values';

export type Values = Record<string, Value>;
/** The number of an entry stays the same for as long as the entry exists. In the shop it is also the address. */
export type Entry = { id: string; values: Values };
export type Group = Entry & { items: Entry[] };
export type ListContent = { settings: Values; groups: Group[] };

/** What a list, an article and an album have in common: a few fields of their own, and entries. */
export type ListShapeOf = {
  /** One entry, in the middle of a sentence. */
  one: string;
  /** The fields whose words name an entry in the editor. */
  name: readonly string[];
  fields: Record<string, ListField>;
  /** Entries stand in named groups, such as the topics of the questions. */
  group?: { one: string; name: string; fields: Record<string, ListField> };
  settings?: Record<string, ListField>;
  /** How many entries visitors may see. */
  least?: number;
  most: number;
  /** The end of each address is the number of an entry. These ends already lead somewhere else. */
  taken?: readonly string[];
};
type EditableList = ListShapeOf & {
  label: string;
  /** What it is good for, on the list of lists. */
  about: string;
  /** Where visitors see it. */
  address: string;
  first: () => ListContent;
};

const closed = {
  JOIN_URL: undefined,
  EVENTS_URL: undefined,
  APPLICATIONS_MODE: 'closed',
  EVENTS_MODE: 'closed',
} as const;
const alone = (items: Entry[]): Group[] => [{ id: 'all', values: {}, items }];

/**
 * Every list that the super admin can edit, with what stands in it until something is published. The name of a list and
 * of a field is stored with each version, so never change one.
 */
export const lists = {
  questions: {
    label: 'Questions and answers',
    about: 'The questions on the page FAQs, by topic',
    address: '/faqs',
    one: 'question',
    name: ['question'],
    group: { one: 'topic', name: 'title', fields: { title: { kind: 'line', label: 'Topic' } } },
    fields: {
      question: { kind: 'line', label: 'Question' },
      answer: {
        kind: 'rich',
        label: 'Answer',
        hint: 'Give no fee, date or condition that ICF Nigeria has not decided.',
      },
      linkLabel: {
        kind: 'line',
        label: 'Words of the link below the answer',
        optional: true,
        group: 'link',
      },
      link: {
        kind: 'link',
        label: 'Where that link leads',
        hint: 'A page of this website such as /events, or an address with https://.',
        optional: true,
        group: 'link',
      },
    },
    most: 200,
    first: () => ({
      settings: {},
      groups: questionGroups.map(({ id, title, questions }) => ({
        id,
        values: { title },
        items: questions.map(({ question, answer, link }, index) => ({
          id: `${id}-${index + 1}`,
          values: {
            question,
            answer: docOf(answer),
            linkLabel: link?.label ?? '',
            link: link?.href ?? '',
          },
        })),
      })),
    }),
  },
  leaders: {
    label: 'Leaders',
    about: 'The people on the page Leadership',
    address: '/leadership',
    one: 'leader',
    name: ['name'],
    group: { one: 'group', name: 'heading', fields: { heading: { kind: 'line', label: 'Group' } } },
    fields: {
      name: { kind: 'line', label: 'Name' },
      credential: {
        kind: 'choice',
        label: 'ICF credential',
        hint: 'Only one that ICF has confirmed.',
        options: ['ACC', 'PCC', 'MCC'],
        optional: true,
      },
      office: { kind: 'line', label: 'Office' },
      picture: {
        kind: 'picture',
        label: 'Portrait',
        hint: 'A square picture fits best. The sides of any other are cut off.',
        least: 550,
        optional: true,
      },
      profile: { kind: 'rich', label: 'Profile', optional: true },
    },
    most: 60,
    first: () => ({
      settings: {},
      groups: leaders.map(({ id, heading, people }) => ({
        id,
        values: { heading },
        items: people.map((one) => ({
          id: one.id,
          values: {
            name: one.name,
            credential: one.credential ?? '',
            office: one.office,
            picture: `leaders/${one.id}`,
            profile: one.profile ? docOf(one.profile) : blankOf({ kind: 'rich', label: '' }),
          },
        })),
      })),
    }),
  },
  partners: {
    label: 'Partners',
    about: 'The logos at the end of the homepage',
    address: '/#our-partners',
    one: 'partner',
    name: ['name'],
    settings: {
      year: {
        kind: 'year',
        label: 'Year that the homepage shows',
        hint: 'Only partners of this year are shown. Move it on once ICF Nigeria has confirmed partners for the new year.',
      },
    },
    fields: {
      name: { kind: 'line', label: 'Name' },
      picture: {
        kind: 'picture',
        label: 'Logo',
        hint: 'The original logo of the company, without a wide border around it.',
        least: 130,
      },
      alt: {
        kind: 'line',
        label: 'What the logo says',
        hint: 'Only if it says more than the name.',
        optional: true,
      },
      website: {
        kind: 'link',
        label: 'Website',
        hint: 'An address with https:// that you opened and compared with the logo.',
        outside: true,
        optional: true,
      },
      year: { kind: 'year', label: 'Partner in the year' },
    },
    most: 100,
    first: () => ({
      settings: { year: String(partnerYear) },
      groups: alone(
        partners.map(({ name, logo, alt, website, year }) => {
          const id = logo.replace(/\.webp$/, '');
          return {
            id,
            values: {
              name,
              picture: `partners/${id}`,
              alt: alt ?? '',
              website: website ?? '',
              year: String(year),
            },
          };
        }),
      ),
    }),
  },
  slides: {
    label: 'Homepage slides',
    about: 'The large photographs at the top of the homepage',
    address: '/',
    one: 'slide',
    name: ['heading1', 'heading2'],
    fields: {
      heading1: { kind: 'line', label: 'Heading, first line' },
      heading2: { kind: 'line', label: 'Heading, second line' },
      copy: { kind: 'text', label: 'Text', hint: 'One or two short sentences.' },
      linkLabel: { kind: 'line', label: 'Words on the button' },
      link: {
        kind: 'link',
        label: 'Where the button leads',
        hint: 'A page of this website such as /about, or an address with https://.',
      },
      picture: {
        kind: 'picture',
        label: 'Photograph',
        hint: 'Its upper and lower edges are cut off on some screens.',
        least: 1800,
        words: 'alt',
      },
      alt: {
        kind: 'line',
        label: 'What the photograph shows',
        hint: 'For people who cannot see it. The people on the first slides are not real: never name them or call them members.',
      },
    },
    least: 1,
    most: 8,
    first: () => ({
      settings: {},
      groups: alone(
        heroSlides(closed).map(({ photo, alt, heading, copy, link }) => ({
          id: photo,
          values: {
            heading1: heading[0],
            heading2: heading[1],
            copy,
            linkLabel: link.label,
            link: link.href,
            picture: `hero/${photo}`,
            alt,
          },
        })),
      ),
    }),
  },
  products: {
    label: 'Shop',
    about: 'The publications and their prices',
    address: '/shop',
    one: 'product',
    name: ['title'],
    fields: {
      title: { kind: 'line', label: 'Title' },
      category: { kind: 'choice', label: 'Category', options: ['Magazine', 'Book'] },
      price: { kind: 'price', label: 'Price in naira', hint: 'Whole naira, such as 4150.' },
      earlier: {
        kind: 'price',
        label: 'Earlier price in naira',
        hint: 'Only if it was really sold at this higher price before. It is shown crossed out.',
        optional: true,
      },
      summary: { kind: 'text', label: 'In one sentence', hint: 'Search engines show this too.' },
      text: { kind: 'rich', label: 'Text on its own page' },
      picture: { kind: 'picture', label: 'Cover', least: 430, words: 'alt' },
      alt: { kind: 'line', label: 'What the cover shows', hint: 'For people who cannot see it.' },
    },
    most: 100,
    taken: ['cart'],
    first: () => ({
      settings: {},
      groups: alone(
        products.map((one) => ({
          id: one.id,
          values: {
            title: one.title,
            category: one.category,
            price: String(one.priceMinor),
            earlier: String(one.earlierMinor),
            summary: one.summary,
            text: docOf(one.text),
            picture: `shop/${one.id}`,
            alt: one.picture.alt,
          },
        })),
      ),
    }),
  },
} as const satisfies Record<string, EditableList>;

export type ListId = keyof typeof lists;
export const listIds = Object.keys(lists) as ListId[];
export const isListId = (value: unknown): value is ListId =>
  typeof value === 'string' && Object.hasOwn(lists, value);
export const listOf = (id: ListId): EditableList => lists[id];

/** Everything that is kept in the form of a list. */
export type ListedId = ListId | PieceId;
export const isListedId = (value: unknown): value is ListedId =>
  isListId(value) || isPieceId(value);
export const shapeOf = (id: ListedId): ListShapeOf =>
  isPieceId(id) ? kinds[kindOf(id)] : lists[id];

/** The place of a value, as a refusal names it: `ada-example.office`, or `settings.year`. */
export const placeOf = (entry: string, field: string) => `${entry}.${field}`;
export const settingsId = 'settings';

/** An entry that was never published. It gets its lasting number with the first publication. */
export const newId = (random: string) => `new-${random}`;
export const isNew = (id: string) => /^new-[0-9a-f]{8,32}$/.test(id);
const idShape = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const rowsOf = (value: unknown): Record<string, unknown>[] => {
  if (!Array.isArray(value) || value.length > 500 || !value.every(isRecord))
    throw new WordsError('', 'invalid');
  return value;
};

/** Everything in a list with the fields that belong to it, in order. */
export const entriesOf = (
  id: ListedId,
  { settings, groups }: ListContent,
): { id: string; values: Values; fields: [string, ListField][] }[] => {
  const { fields, group, settings: more } = shapeOf(id);
  return [
    ...(more ? [{ id: settingsId, values: settings, fields: Object.entries(more) }] : []),
    ...groups.flatMap((one) => [
      ...(group ? [{ id: one.id, values: one.values, fields: Object.entries(group.fields) }] : []),
      ...one.items.map((item) => ({ ...item, fields: Object.entries(fields) })),
    ]),
  ];
};

/** Checks a whole list and keeps only what is named above. A field that is not there is empty. */
export function readList(id: ListedId, stored: unknown): ListContent {
  const { fields, group, settings } = shapeOf(id);
  const seen = new Set([settingsId]);
  const readId = (value: unknown) => {
    if (typeof value !== 'string' || value.length > 100 || !idShape.test(value) || seen.has(value))
      throw new WordsError('', 'invalid');
    seen.add(value);
    return value;
  };
  const readValues = (entry: string, known: Record<string, ListField> = {}, value: unknown) => {
    if (!isRecord(value)) throw new WordsError('', 'invalid');
    const values: Values = {};
    for (const [key, field] of Object.entries(known)) {
      if (!Object.hasOwn(value, key)) {
        values[key] = blankOf(field);
        continue;
      }
      const read = schemaOf(field).safeParse(value[key]);
      if (!read.success) {
        const problem = JSON.stringify(read.error.issues).match(/"message":"(link|long)"/)?.[1];
        throw new WordsError(
          placeOf(entry, key),
          (problem as 'link' | 'long' | undefined) ??
            (field.kind === 'price' || field.kind === 'year' ? 'number' : 'invalid'),
        );
      }
      values[key] = read.data;
    }
    return values;
  };
  if (!isRecord(stored)) throw new WordsError('', 'invalid');
  const groups = rowsOf(stored.groups).map((row) => {
    const own = readId(row.id);
    return {
      id: own,
      values: readValues(own, group?.fields, row.values),
      items: rowsOf(row.items).map((item) => {
        const one = readId(item.id);
        return { id: one, values: readValues(one, fields, item.values) };
      }),
    };
  });
  // Without named groups there is exactly one, which nobody sees.
  if (!group && groups.length !== 1) throw new WordsError('', 'invalid');
  return { settings: readValues(settingsId, settings, stored.settings), groups };
}

export const firstList = (id: ListId) => readList(id, lists[id].first());
/** An article or album as it came with the project, or an empty one to start from. */
export function firstPiece(id: PieceId) {
  const { settings = {}, items = [] } = ownPiece(id) ?? {};
  return readList(id, { settings, groups: alone(items) });
}
export const firstLists = () =>
  Object.fromEntries(listIds.map((id) => [id, firstList(id)])) as Record<ListId, ListContent>;

/** What still has to be filled in before visitors may see the list. */
export const missingInList = (id: ListedId, content: ListContent) =>
  entriesOf(id, content).flatMap((entry) =>
    fieldsMissing(entry.fields, (key) => !isEmpty(entry.values[key]!)).map((key) =>
      placeOf(entry.id, key),
    ),
  );

/** Whether there are too few or too many entries. */
export function countIsWrong(id: ListedId, { groups }: ListContent) {
  const { least = 0, most } = shapeOf(id);
  const count = groups.reduce((sum, { items }) => sum + items.length, 0);
  return count < least || count > most;
}

/** An earlier price that is not higher than the price would promise a reduction that does not exist. */
export const wrongPrices = (id: ListedId, content: ListContent) =>
  id !== 'products'
    ? []
    : content.groups
        .flatMap(({ items }) => items)
        .filter(
          ({ values: { price, earlier } }) =>
            earlier && BigInt(earlier as string) <= BigInt((price as string) || 0),
        )
        .map((one) => placeOf(one.id, 'earlier'));

const valuesOf = (id: ListedId, content: ListContent, kind: ListField['kind']) =>
  entriesOf(id, content).flatMap((entry) =>
    entry.fields
      .filter(([, field]) => field.kind === kind)
      .map(([key]) => [placeOf(entry.id, key), entry.values[key]!] as const),
  );

/** Every address that the list leads to, with the place it stands in. */
export const linksInList = (id: ListedId, content: ListContent): [string, string][] => [
  ...valuesOf(id, content, 'link').flatMap(([place, href]): [string, string][] =>
    typeof href === 'string' && href ? [[place, href]] : [],
  ),
  ...valuesOf(id, content, 'rich').flatMap(([place, doc]) =>
    typeof doc === 'string' ? [] : linksOf(doc).map((href): [string, string] => [place, href]),
  ),
];

/** Every picture that the list shows, with the place it stands in. */
export const picturesInList = (id: ListedId, content: ListContent): [string, string][] =>
  valuesOf(id, content, 'picture').flatMap(([place, picture]): [string, string][] =>
    typeof picture === 'string' && picture ? [[place, picture]] : [],
  );

const addressOf = (words: string) =>
  words
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '');

/** A number that nothing else has, made from a name. */
export function lastingName(name: string, what: string, used: ReadonlySet<string>) {
  const start = addressOf(name) || what;
  // `new-…` is kept for what was not published yet.
  const base = isNew(start) ? `${what}-${start}` : start;
  let own = base;
  for (let count = 2; used.has(own); count++) own = `${base}-${count}`;
  return own;
}

/** Gives each new entry its lasting number, made from its name. It is never changed again. */
export function withLastingIds(id: ListedId, content: ListContent): ListContent {
  const { name, group, taken = [], one } = shapeOf(id);
  const used = new Set([
    settingsId,
    ...taken,
    ...content.groups.flatMap((row) => [row.id, ...row.items.map((item) => item.id)]),
  ]);
  const lasting = (entry: Entry, names: readonly string[], what: string) => {
    if (!isNew(entry.id)) return entry.id;
    const own = lastingName(names.map((key) => entry.values[key]).join(' '), what, used);
    used.add(own);
    return own;
  };
  return {
    settings: content.settings,
    groups: content.groups.map((row) => ({
      ...row,
      id: group ? lasting(row, [group.name], group.one) : row.id,
      items: row.items.map((item) => ({ ...item, id: lasting(item, name, one) })),
    })),
  };
}
