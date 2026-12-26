import type {
  ImportCandidate,
  globalStatuses,
  importDateFormats,
  importDecisions,
  importResults,
  importSources,
} from '@/platform/database/schema';
import { csvLimits, type CsvRow } from '@/platform/files/csv';
import { nameKey } from './matches';

export type ImportSource = (typeof importSources)[number];
export type ImportResult = (typeof importResults)[number];
export type ImportDecision = (typeof importDecisions)[number];
export type DateFormat = (typeof importDateFormats)[number];
type GlobalStatus = (typeof globalStatuses)[number];

type FieldRule = {
  label: string;
  required?: boolean;
  /** Needs the order of day and month. */
  date?: boolean;
  guesses: readonly string[];
};
/** Files about people, for Membership. The others hold money, for Finance. */
const peopleSources: readonly ImportSource[] = ['master_list', 'global_report', 'historic_form'];
export const isMoney = (source: ImportSource) => !peopleSources.includes(source);
/** The sheets of the January register. They are added only together: see register.ts. */
export const isInterim = (source: ImportSource) => source.startsWith('interim_');

const person = {
  chapterId: { label: 'Chapter ID', guesses: ['chapterid', 'chaptermemberid'] },
  fullName: { label: 'Full name', guesses: ['fullname', 'name', 'membername'] },
  email: { label: 'Email', guesses: ['email', 'emailaddress'] },
  globalId: { label: 'ICF Global ID', guesses: ['globalid', 'icfglobalid', 'icfid'] },
} satisfies Record<string, FieldRule>;
/**
 * PROVISIONAL: nobody has seen ICF Nigeria's real files yet (D04). A person chooses the column for each
 * field; the guesses only save them time.
 */
export const importFields: Readonly<Record<ImportSource, Readonly<Record<string, FieldRule>>>> = {
  master_list: {
    chapterId: { label: 'Chapter ID', required: true, guesses: ['chapterid', 'chaptermemberid'] },
    fullName: { label: 'Full name', required: true, guesses: ['fullname', 'name', 'membername'] },
    email: { label: 'Email', guesses: ['email', 'emailaddress'] },
    globalId: { label: 'ICF Global ID', guesses: ['globalid', 'icfglobalid', 'icfid'] },
    credential: { label: 'ICF credential', guesses: ['credential', 'icfcredential'] },
    chapterStatus: { label: 'Status in the list', guesses: ['status', 'chapterstatus'] },
  },
  global_report: {
    globalId: {
      label: 'ICF Global ID',
      required: true,
      guesses: ['globalid', 'icfglobalid', 'icfid', 'memberid'],
    },
    fullName: { label: 'Full name', required: true, guesses: ['fullname', 'name', 'membername'] },
    email: { label: 'Email', guesses: ['email', 'emailaddress'] },
    expiresOn: {
      label: 'Membership end date',
      date: true,
      guesses: ['expirydate', 'expirationdate', 'enddate', 'expires', 'validuntil'],
    },
    globalStatus: { label: 'Status in the report', guesses: ['status', 'membershipstatus'] },
  },
  historic_form: {
    ...person,
    fullName: { ...person.fullName, required: true },
    credential: { label: 'ICF credential', guesses: ['credential', 'icfcredential'] },
    phone: { label: 'Phone', guesses: ['phone', 'phonenumber', 'mobile', 'telephone'] },
  },
  payment_history: {
    sourceReference: {
      label: 'Payment reference',
      required: true,
      guesses: ['reference', 'paymentreference', 'transactionreference', 'transactionid'],
    },
    paidOn: {
      label: 'Date paid',
      required: true,
      date: true,
      guesses: ['date', 'datepaid', 'paymentdate', 'paidon'],
    },
    amount: { label: 'Amount', required: true, guesses: ['amount', 'amountpaid', 'amountngn'] },
    currency: { label: 'Currency', guesses: ['currency'] },
    ...person,
    receiptNumber: { label: 'Receipt number', guesses: ['receipt', 'receiptnumber', 'receiptno'] },
    payerName: { label: 'Payer', guesses: ['payer', 'payername', 'paidby'] },
    purpose: { label: 'Purpose', guesses: ['purpose', 'narration', 'description'] },
  },
  opening_balance: {
    amount: { label: 'Balance', required: true, guesses: ['balance', 'openingbalance', 'amount'] },
    currency: { label: 'Currency', guesses: ['currency'] },
    ...person,
  },
  // The headings of docs/january-pack/Interim-Renewals-Register-2027.xlsx.
  interim_renewals: {
    renewalReference: {
      label: 'Renewal reference',
      required: true,
      guesses: ['renewalreference'],
    },
    fullName: { label: 'Full name', required: true, guesses: ['memberfullnamebeneficiary'] },
    chapterId: { label: 'Chapter ID', guesses: ['chapterorapplicationidifknown'] },
    email: { label: 'Email', guesses: ['email'] },
    globalId: { label: 'ICF Global ID', guesses: ['icfglobalidifany'] },
    tier: { label: 'Tier', guesses: ['approvedtier'] },
    purpose: { label: 'Purpose', guesses: ['purpose'] },
    amount: { label: 'Amount due', required: true, guesses: ['amountduengn'] },
    confirmedBy: { label: 'Confirmed by', required: true, guesses: ['confirmedbymembership'] },
    paidOn: { label: 'Date confirmed', date: true, required: true, guesses: ['dateconfirmed'] },
    received: { label: 'Amount received', guesses: ['amountreceivedngn'] },
  },
  interim_payments: {
    sourceReference: { label: 'Payment number', required: true, guesses: ['paymentnumber'] },
    paidOn: { label: 'Date received', required: true, date: true, guesses: ['datereceived'] },
    renewalReference: {
      label: 'Renewal reference',
      required: true,
      guesses: ['renewalreference'],
    },
    amount: { label: 'Amount', required: true, guesses: ['amountngn'] },
    payerName: { label: 'Payer', guesses: ['payernameorcompany'] },
    bankReference: { label: 'Bank reference', guesses: ['bankreference'] },
    onStatement: {
      label: 'Seen on bank statement',
      required: true,
      guesses: ['seenonbankstatement'],
    },
    checkedBy: { label: 'Checked by', required: true, guesses: ['checkedbyfinance'] },
    fromUnmatched: {
      label: 'Came from Unmatched',
      required: true,
      guesses: ['camefromunmatched'],
    },
    financeApproval: {
      label: 'Finance Director approval',
      required: true,
      guesses: ['financedirectorapprovalnamedate'],
    },
    presidentApproval: {
      label: 'President approval',
      required: true,
      guesses: ['presidentapprovalnamedate'],
    },
    receiptNumber: { label: 'Receipt number', required: true, guesses: ['receiptnumber'] },
    counted: { label: 'Counted', guesses: ['counted'] },
  },
  interim_unmatched: {
    sourceReference: { label: 'Item number', required: true, guesses: ['itemnumber'] },
    paidOn: { label: 'Date received', required: true, date: true, guesses: ['datereceived'] },
    amount: { label: 'Amount', required: true, guesses: ['amountngn'] },
    payerName: { label: 'Payer', guesses: ['payerasshownbythebank'] },
    bankReference: { label: 'Bank reference', guesses: ['bankreference'] },
    unmatchedStatus: { label: 'Status', required: true, guesses: ['status'] },
    movedTo: { label: 'Moved to payment', required: true, guesses: ['movedtopaymentnumber'] },
  },
};

export function guessColumn(field: FieldRule, headings: readonly string[]): string {
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');
  return headings.find((heading) => field.guesses.includes(plain(heading))) ?? '';
}

/** Problems with the file itself, found while reading. The rest can be worked out again from the data. */
const unreadable = ['wrong_columns', 'too_long'] as const;
export type FileRow = { number: number; data: Record<string, string>; broken: string[] };

/** Ways of writing "nothing" in a list. */
const blank = /^(n\/?a|none|nil|null|-+)$/i;

/** Keeps only the chosen columns. */
export function pickColumns(
  headings: readonly string[],
  rows: readonly CsvRow[],
  columns: Readonly<Record<string, string>>,
): FileRow[] {
  const places = Object.entries(columns).map(
    ([field, name]) => [field, headings.indexOf(name)] as const,
  );
  return rows.map(({ number, cells }) => {
    const long = places.some(([, at]) => (cells[at] ?? '').length > csvLimits.cell);
    // Extra cells move everything after them, so such a row cannot be trusted.
    const uneven = cells.length < headings.length || cells.slice(headings.length).some(Boolean);
    return {
      number,
      data: Object.fromEntries(
        places.map(([field, at]) => {
          const value = (cells[at] ?? '').slice(0, csvLimits.cell);
          return [field, field !== 'fullName' && blank.test(value) ? '' : value];
        }),
      ),
      broken: [...(uneven ? ['wrong_columns'] : []), ...(long ? ['too_long'] : [])],
    };
  });
}
export const stillBroken = (reasons: readonly string[]) =>
  reasons.filter((reason) => (unreadable as readonly string[]).includes(reason));

const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

/** Returns YYYY-MM-DD, or null. The order of day and month is chosen by a person and never guessed. */
export function readDate(value: string, format: DateFormat): string | null {
  const text = value.replace(/[ T]+0?0:00(:00)?(\.0+)?Z?$/, '').trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const words = /^(\d{1,2})[ -]([a-z]{3,9})\.?[ ,-]+(\d{4})$/i.exec(text);
  const wordsFirst = /^([a-z]{3,9})\.? (\d{1,2}),? (\d{4})$/i.exec(text);
  const slashes = /^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})$/.exec(text);
  const monthOf = (name: string) => months.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  let parts: number[] | null = null;
  if (iso) parts = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (words) parts = [Number(words[3]), monthOf(words[2]!), Number(words[1])];
  else if (wordsFirst)
    parts = [Number(wordsFirst[3]), monthOf(wordsFirst[1]!), Number(wordsFirst[2])];
  else if (slashes) {
    const [a, b, c] = slashes.slice(1).map(Number) as [number, number, number];
    parts = format === 'ymd' || a > 31 ? [a, b, c] : format === 'dmy' ? [c, b, a] : [c, a, b];
  }
  if (!parts) return null;
  const [year, month, day] = parts as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1990 || year > 2100 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    return null;
  return date.toISOString().slice(0, 10);
}

export type KnownMember = {
  id: string;
  name: string;
  emails: readonly (string | null)[];
  chapterId: string | null;
  verifiedGlobalId: string | null;
  claimedGlobalIds: readonly (string | null)[];
  /** The Chapter record says active and a term covers today. */
  currentMember: boolean;
  phone?: string | null;
  /** Something was said about a credential before. */
  hasCredential?: boolean;
  /** They sign in and keep their own details. */
  hasAccount?: boolean;
  /** The newest finding about ICF Global status, and the date it describes. */
  latest: { status: GlobalStatus; validUntil: string | null; on: string } | null;
};
export type Reading = {
  number: number;
  data: Record<string, string>;
  result: ImportResult;
  reasons: string[];
  notes: string[];
  memberId: string | null;
  candidates: ImportCandidate[];
};

export const emailKey = (value: string) => value.trim().toLowerCase();
export const globalKey = (value: string) => value.trim().toUpperCase();
/** The same for "ICF-001", "icf 001" and "ICF1", which a spreadsheet may have changed. "20-1" is not "201". */
export const looseId = (value: string) =>
  value
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/(?<=\p{L})-|-(?=\p{L})/gu, '')
    .replace(/(^|\D)0+(?=\d)/g, '$1');
const validEmail = /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[^\s@<>"(),;:.]{2,}$/;

/** Same, close enough when an exact ID already agrees (one name has more parts), or different. */
export function compareNames(one: string, other: string): 'same' | 'close' | 'different' {
  const [a, b] = [nameKey(one), nameKey(other)];
  if (a === b) return 'same';
  const [short, long] = [a.split(' '), b.split(' ')].sort((x, y) => x.length - y.length);
  return short!.length > 1 && short!.every((part) => long!.includes(part)) ? 'close' : 'different';
}

export function group<T>(items: readonly T[], keysOf: (item: T) => readonly (string | null)[]) {
  const map = new Map<string, T[]>();
  for (const item of items)
    for (const key of new Set(keysOf(item))) if (key) map.set(key, [...(map.get(key) ?? []), item]);
  return map;
}

export function problemsOf(source: ImportSource, data: Record<string, string>): string[] {
  const { chapterId = '', globalId = '', fullName = '', email = '' } = data;
  const text = Object.entries(data).flatMap(([field, value]) => (field === 'amount' ? [] : value));
  const problems: string[] = [];
  if (text.some((value) => /^[=+@|\uff1d\uff0b\uff0d\uff20]|^-(?!$)/.test(value)))
    problems.push('formula');
  if (importFields[source].fullName?.required && !/\p{L}/u.test(fullName)) problems.push('no_name');
  // A long number that a spreadsheet has shortened, such as 1.23E+11. The real one is lost.
  if ([chapterId, globalId].some((id) => /^\d+([.,]\d+)?E\+?\d+$/i.test(id)))
    problems.push('shortened_number');
  else if (chapterId && !/^[\p{L}\p{N}][\p{L}\p{N}/ ._-]{0,39}$/u.test(chapterId))
    problems.push('bad_chapter_id');
  if (globalId && !/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(globalKey(globalId)))
    problems.push('bad_global_id');
  if (source === 'global_report' && !globalId) problems.push('no_global_id');
  if (email && !validEmail.test(email)) problems.push('bad_email');
  return problems;
}

/** What a report says about one person, as at the date of the report. Unclear whenever it is not plain. */
export function readGlobalStatus(
  data: Record<string, string>,
  fileDate: string,
  format: DateFormat,
): { status: 'valid' | 'expired' | 'unclear'; validUntil: string | null } | null {
  const given = data.expiresOn ?? '';
  const validUntil = given ? readDate(given, format) : null;
  if (given && !validUntil) return null;
  if (!validUntil) return { status: 'unclear', validUntil: null };
  const status = validUntil >= fileDate ? 'valid' : 'expired';
  const word = (data.globalStatus ?? '').toLowerCase();
  const says = /^(active|current|valid)$/.test(word) ? 'valid' : word ? 'expired' : status;
  // An unknown word, or a word that disagrees with the date, is for a person to look at.
  const known = !word || /^(active|current|valid|expired|lapsed|inactive)$/.test(word);
  return { status: known && says === status ? status : 'unclear', validUntil };
}

const order = { high: 0, medium: 1, low: 2 } as const;

/** Finds people by exact ID, and suggests people by anything weaker. */
export function createFinder(members: readonly KnownMember[]) {
  const byChapterId = group(members, (one) => [one.chapterId]);
  const byGlobalId = group(members, (one) => [one.verifiedGlobalId]);
  const byClaim = group(members, (one) => one.claimedGlobalIds.map((id) => id && globalKey(id)));
  const byEmail = group(members, (one) => one.emails.map((email) => email && emailKey(email)));
  const byName = group(members, (one) => [nameKey(one.name)]);

  function suggest(data: Record<string, string>): ImportCandidate[] {
    const found = new Map<string, Set<string>>();
    const add = (reason: string, people: KnownMember[] = []) => {
      for (const { id } of people) found.set(id, (found.get(id) ?? new Set()).add(reason));
    };
    if (data.globalId) {
      add('global_id', byGlobalId.get(globalKey(data.globalId)));
      add('claimed_global_id', byClaim.get(globalKey(data.globalId)));
    }
    if (data.email) add('email', byEmail.get(emailKey(data.email)));
    add('name', byName.get(nameKey(data.fullName ?? '')));
    return [...found]
      .map(([memberId, reasons]) => ({
        memberId,
        reasons: [...reasons],
        confidence:
          reasons.has('global_id') || (reasons.has('name') && reasons.size > 1)
            ? ('high' as const)
            : reasons.has('name')
              ? ('low' as const)
              : ('medium' as const),
      }))
      .sort(
        (a, b) => order[a.confidence] - order[b.confidence] || a.memberId.localeCompare(b.memberId),
      )
      .slice(0, 10);
  }
  return { byChapterId, byGlobalId, suggest };
}

/**
 * Sorts every row of a file. Only an exact Chapter ID or a verified Global ID matches a person; a name,
 * an email or a claimed ID only suggests one. Reads nothing and changes nothing, so it can be run again
 * just before an approval to see whether the answer is still the same.
 */
export function sortRows(
  source: ImportSource,
  rows: readonly FileRow[],
  members: readonly KnownMember[],
  { fileDate, format }: { fileDate: string; format: DateFormat },
): Reading[] {
  const { byChapterId, byGlobalId, suggest } = createFinder(members);
  const byLooseId = group(members, (one) => [one.chapterId && looseId(one.chapterId)]);
  const inFile = {
    chapterId: group(rows, ({ data }) => [looseId(data.chapterId ?? '')]),
    globalId: group(rows, ({ data }) => [globalKey(data.globalId ?? '')]),
    email: group(rows, ({ data }) => [emailKey(data.email ?? '')]),
    name: group(rows, ({ data }) => [nameKey(data.fullName ?? '')]),
  };
  const repeated = (map: Map<string, FileRow[]>, key: string) => (map.get(key)?.length ?? 0) > 1;

  return rows.map(({ number, data, broken }) => {
    const reading = (result: ImportResult, more: Partial<Reading> = {}): Reading => ({
      number,
      data,
      result,
      reasons: [],
      notes: [],
      memberId: null,
      candidates: [],
      ...more,
    });
    const problems = [...broken, ...problemsOf(source, data)];
    const globalId = globalKey(data.globalId ?? '');
    if (repeated(inFile.chapterId, looseId(data.chapterId ?? '')))
      problems.push('repeated_chapter_id');
    if (repeated(inFile.globalId, globalId)) problems.push('repeated_global_id');
    const finding = source === 'global_report' ? readGlobalStatus(data, fileDate, format) : null;
    if (source === 'global_report' && !finding) problems.push('bad_date');
    if (problems.length) return reading('rejected', { reasons: problems });

    if (source === 'master_list') {
      const chapterId = data.chapterId ?? '';
      const [known] = byChapterId.get(chapterId) ?? [];
      if (known) {
        const names = compareNames(data.fullName!, known.name);
        const others = globalId ? (byGlobalId.get(globalId) ?? []) : [];
        const differs = [
          ...(names === 'different' ? ['name_differs'] : []),
          ...(data.email &&
          !known.emails.some((email) => email && emailKey(email) === emailKey(data.email!))
            ? ['email_differs']
            : []),
          ...(globalId && known.verifiedGlobalId && known.verifiedGlobalId !== globalId
            ? ['global_id_differs']
            : []),
          ...(others.some((other) => other.id !== known.id) ? ['global_id_elsewhere'] : []),
        ];
        return reading(differs.length ? 'conflict' : 'no_change', {
          memberId: known.id,
          reasons: differs,
          notes: [
            ...(names === 'close' ? ['name_close'] : []),
            ...(globalId &&
            !known.verifiedGlobalId &&
            !known.claimedGlobalIds.some((id) => id && globalKey(id) === globalId)
              ? ['global_id_new']
              : []),
          ],
        });
      }
      const candidates = suggest(data);
      if (!chapterId) return reading('held', { reasons: ['no_chapter_id'], candidates });
      const spelling = byLooseId.get(looseId(chapterId)) ?? [];
      if (spelling.length)
        return reading('conflict', { reasons: ['chapter_id_spelling'], candidates });
      const twice = [
        ...(data.email && repeated(inFile.email, emailKey(data.email))
          ? ['same_email_in_file']
          : []),
        ...(repeated(inFile.name, nameKey(data.fullName!)) ? ['same_name_in_file'] : []),
      ];
      if (candidates.length || twice.length)
        return reading('duplicate', {
          reasons: [...(candidates.length ? ['may_be_known'] : []), ...twice],
          candidates,
        });
      return reading('ready', { reasons: ['new_person'] });
    }

    const { status, validUntil } = finding!;
    const [known] = byGlobalId.get(globalId) ?? [];
    const unpaid = status === 'valid' && !known?.currentMember ? ['no_chapter_membership'] : [];
    if (!known) {
      const candidates = suggest(data);
      return candidates.length
        ? reading('duplicate', { reasons: ['may_be_known'], notes: unpaid, candidates })
        : reading('held', { reasons: ['not_known'], notes: unpaid });
    }
    const matched = { memberId: known.id, notes: [...unpaid] };
    const { latest } = known;
    if (latest && latest.on > fileDate)
      return reading('no_change', { ...matched, reasons: ['newer_known'] });
    if (latest && latest.status === status && latest.validUntil === validUntil)
      return reading('no_change', matched);
    if (latest && latest.on === fileDate)
      return reading('conflict', { ...matched, reasons: ['same_date_differs'] });
    if (status === 'unclear' && latest && ['valid', 'expired'].includes(latest.status))
      return reading('conflict', { ...matched, reasons: ['now_unclear'] });
    const names = compareNames(data.fullName!, known.name);
    if (names === 'different')
      return reading('conflict', { ...matched, reasons: ['name_differs'] });
    return reading('ready', {
      ...matched,
      reasons: [
        latest?.status === status && validUntil !== latest.validUntil
          ? 'date_changed'
          : `now_${status}`,
      ],
      notes: [...unpaid, ...(names === 'close' ? ['name_close'] : [])],
    });
  });
}

/** What a reviewer may decide about a row. Everything else needs a corrected file or a later step. */
export function choicesFor(
  source: ImportSource,
  row: Pick<Reading, 'result' | 'reasons' | 'memberId' | 'candidates'>,
  members: ReadonlyMap<string, Pick<KnownMember, 'chapterId' | 'verifiedGlobalId' | 'hasAccount'>>,
): { newPerson: boolean; samePerson: string[]; leaveOut: boolean } {
  const { result, reasons, memberId, candidates } = row;
  const none = { newPerson: false, samePerson: [], leaveOut: false };
  if (result === 'ready') return { ...none, leaveOut: true };
  if (
    result === 'conflict' &&
    (source === 'global_report' || isMoney(source)) &&
    reasons.join() === 'name_differs'
  )
    return { ...none, samePerson: [memberId!], leaveOut: true };
  if (result !== 'duplicate') return none;
  // A person keeps the ID they already have. Joining two records is a separate step (P13).
  const free = candidates.filter(({ memberId: id }) => {
    const known = members.get(id);
    if (isMoney(source)) return Boolean(known);
    if (source === 'historic_form') return known && !known.hasAccount;
    return known && (source === 'master_list' ? !known.chapterId : !known.verifiedGlobalId);
  });
  return {
    newPerson:
      source === 'master_list' && !candidates.some(({ reasons }) => reasons.includes('global_id')),
    samePerson: free.map((candidate) => candidate.memberId),
    leaveOut: true,
  };
}
