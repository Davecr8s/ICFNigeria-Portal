/** Something that every visitor may read, and where it stands. */
export type Entry = {
  title: string;
  category: string;
  href: string;
  /** Shown when the search words are only in the title. */
  summary: string;
  /** The words of the page, one paragraph each. */
  text?: string[];
  /** Other words that people use for it. They are searched and never shown. */
  keywords?: string;
  note?: 'Draft' | 'In preparation' | 'Cancelled';
};
export type Result = Pick<Entry, 'title' | 'category' | 'href' | 'note'> & { description: string };

export const shortest = 2;
export const longest = 100;

/** Small letters, no accents, and one space between words. */
export const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const withoutAnd = (text: string) => text.replace(/ and /g, ' ');

/** Too common to say what somebody is looking for. */
const common = new Set(
  'a an and are as at be by can do does for from how i in is it me much my of on or our that the this to was we what when where which who why will with you your'.split(
    ' ',
  ),
);
/** Words that visitors use for the same thing. */
const alike = [
  'apply application applications join joining register registration enrol',
  'fee fees dues price cost pay paid payment payments',
  'news article articles blog',
  'picture pictures photo photos image images gallery',
  'leader leaders leadership directors trustees',
  'member members membership',
  'event events webinar webinars conference',
  'support help assistance',
  'delete deletion erase remove',
  'faq faqs questions',
  'renew renewal renewals',
  'activate activation',
  'shop store publications',
].map((group) => group.split(' '));
const spellings: [RegExp, string][] = [
  [/\blog ?(in|on)\b|\bsignin\b/g, 'sign in'],
  [/\be mails?\b/g, 'email'],
  [/\bfrequently asked questions?\b/g, 'faq'],
  [/\bterms and conditions\b/g, 'terms conditions'],
];

const stem = (word: string) => {
  const short = word.replace(/(ing|ed|es|s)$/, '');
  return short.length >= 4 ? short : word;
};
/** One letter wrong, missing, extra or swapped with its neighbour. The first letter must be right. */
export function nearlySame(a: string, b: string) {
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const [restA, restB] = [a.slice(i), b.slice(i)];
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}

/** How well one word of the search fits one word of a page, from 0 to 1. */
function fit(asked: string, word: string) {
  if (asked === word) return 1;
  if (stem(asked) === stem(word)) return 0.9;
  if (word.startsWith(asked)) return 0.7;
  if (asked.length >= 5 && nearlySame(asked, word)) return 0.4;
  return 0;
}

type Field = { words: string[]; weight: number };
export type Indexed = { entry: Entry; title: string; fields: Field[] };

export function indexOf(entries: Entry[]): Indexed[] {
  return entries.map((entry) => {
    const field = (text: string, weight: number) => ({
      words: [...new Set(plain(text).split(' '))],
      weight,
    });
    return {
      entry,
      title: withoutAnd(plain(entry.title)),
      fields: [
        field(entry.title, 10),
        field(entry.keywords ?? '', 6),
        field(entry.category, 3),
        field([entry.summary, ...(entry.text ?? [])].join(' '), 2),
      ],
    };
  });
}

function wordsOf(query: string) {
  let text = plain(query);
  for (const [other, usual] of spellings) text = text.replace(other, usual);
  const all = [...new Set(text.split(' ').filter(Boolean))];
  const telling = all.filter((word) => !common.has(word));
  return (telling.length ? telling : all).slice(0, 12).map((word) => ({
    word,
    others: alike.find((group) => group.includes(word))?.filter((one) => one !== word) ?? [],
  }));
}
type Asked = ReturnType<typeof wordsOf>[number];

const inField = ({ word, others }: Asked, field: Field) =>
  field.weight *
  field.words.reduce(
    (best, one) => Math.max(best, fit(word, one), others.includes(one) ? 0.5 : 0),
    0,
  );

const longestSnippet = 170;
/** The part of the page that says most about the search, as plain words. */
function describe(entry: Entry, asked: Asked[]) {
  let best = entry.summary;
  let most = 0;
  for (const part of entry.text ?? []) {
    const { words } = indexOf([{ ...entry, title: '', category: '', summary: part, text: [] }])[0]!
      .fields[3]!;
    const found = asked.reduce((sum, one) => sum + inField(one, { words, weight: 1 }), 0);
    if (found > most) [best, most] = [part, found];
  }
  if (best.length <= longestSnippet) return best;
  // Starts at the sentence that holds the first word found, so that a long paragraph shows why it is here.
  const sentences = best.match(/[^.!?]+[.!?]*\s*/g) ?? [best];
  const from = sentences.findIndex((sentence) =>
    plain(sentence)
      .split(' ')
      .some((word) => asked.some((one) => fit(one.word, word) > 0)),
  );
  const rest = sentences.slice(Math.max(0, from)).join('').trim();
  return rest.length <= longestSnippet
    ? rest
    : `${rest.slice(0, longestSnippet).replace(/\s+\S*$/, '')}…`;
}

/** Best first. An exact title always wins, then words in titles, then other names, then the text. */
export function find(index: Indexed[], query: string): Result[] {
  const asked = wordsOf(query);
  if (!asked.length) return [];
  const phrase = withoutAnd(plain(query));
  // A long question may hold one word that no page has.
  const needed = asked.length >= 4 ? asked.length - 1 : asked.length;
  return index
    .flatMap(({ entry, title, fields }) => {
      const scores = asked.map((one) => Math.max(...fields.map((field) => inField(one, field))));
      if (scores.filter(Boolean).length < needed) return [];
      let score = scores.reduce((sum, one) => sum + one, 0) / asked.length;
      if (title.startsWith(`${phrase} `)) score += 20;
      else if (` ${title} `.includes(` ${phrase} `)) score += 10;
      // What people can use now comes before a draft or a page without words.
      if (entry.note) score *= 0.6;
      if (title === phrase) score += 1000;
      return [{ entry, score }];
    })
    .sort((a, b) => b.score - a.score)
    .map(({ entry }) => ({
      title: entry.title,
      category: entry.category,
      href: entry.href,
      note: entry.note,
      description: describe(entry, asked),
    }));
}
