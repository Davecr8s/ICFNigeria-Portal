import { parseAmount } from '@/platform/money';
import {
  compareNames,
  createFinder,
  emailKey,
  globalKey,
  group,
  isInterim,
  isMoney,
  problemsOf,
  readDate,
  sortRows,
  type DateFormat,
  type FileRow,
  type ImportResult,
  type ImportSource,
  type KnownMember,
  type Reading,
} from './import-rows';
import { readPhone } from './fields';

/** What a person said about the file, and what the portal and the rest of the register already hold. */
export type Context = {
  fileDate: string;
  format: DateFormat;
  /** What every amount is in, when the file has no column for it. */
  currency?: string | null;
  positiveMeans?: 'owes' | 'credit' | null;
  earlier?: readonly {
    memberId: string;
    sourceReference: string;
    paidOn: string;
    amountMinor: bigint;
    currency: string;
    receiptNumber: string | null;
  }[];
  balances?: readonly {
    memberId: string;
    asAt: string;
    amountMinor: bigint;
    currency: string;
  }[];
  /** References of money that the portal has already recorded. */
  recorded?: ReadonlySet<string>;
  /** The newest checked sheets of the January register. */
  renewals?: readonly Reading[] | null;
  payments?: readonly Reading[] | null;
};

export const referenceKey = (value: string) => value.trim().toUpperCase();

/** "-1,500.50" and "(1,500.50)" are below zero. Null when it is not a plain amount. */
export function readMoney(text: string): bigint | null {
  const value = text.trim();
  const inside = /^\((.+)\)$/.exec(value)?.[1];
  const below = inside !== undefined || value.startsWith('-');
  const digits = (inside ?? value.replace(/^-/, '')).trim();
  const size = /^0+(\.0{1,2})?$/.test(digits) ? 0n : parseAmount(digits);
  return size === null ? null : below ? -size : size;
}

export type RowMoney = { period: string; currency: string; amountMinor: bigint };
/** The money in one row, whatever its result. Null when the amount or the currency cannot be read. */
export function moneyOf(
  source: ImportSource,
  data: Record<string, string>,
  context: Pick<Context, 'fileDate' | 'format' | 'currency' | 'positiveMeans'>,
): RowMoney | null {
  if (!isMoney(source)) return null;
  const read = readMoney(data.amount ?? '');
  const currency = (data.currency || context.currency || '').toUpperCase();
  if (read === null || !/^[A-Z]{3}$/.test(currency)) return null;
  const balance = source === 'opening_balance';
  const date = balance ? context.fileDate : readDate(data.paidOn ?? '', context.format);
  return {
    period: date?.slice(0, 4) ?? 'unknown',
    currency,
    amountMinor: balance && context.positiveMeans === 'credit' ? -read : read,
  };
}

/** Rows of the January register that hold only the number printed in advance. */
const unused: Partial<Record<ImportSource, readonly string[]>> = {
  interim_renewals: ['fullName', 'chapterId', 'email', 'globalId', 'amount', 'confirmedBy'],
  interim_payments: ['paidOn', 'renewalReference', 'amount', 'payerName', 'bankReference'],
  interim_unmatched: ['paidOn', 'amount', 'payerName', 'bankReference'],
};
export function splitEmpty(source: ImportSource, rows: readonly FileRow[]) {
  const fields = unused[source];
  const used = fields ? rows.filter(({ data }) => fields.some((field) => data[field])) : [...rows];
  return { used, empty: rows.length - used.length };
}

/** What an old form could add to a record, and where it disagrees. */
export function compareForm(data: Record<string, string>, known: KnownMember) {
  const phone = data.phone ? readPhone(data.phone) : null;
  const globalId = data.globalId ? globalKey(data.globalId) : null;
  const claims = known.claimedGlobalIds.flatMap((id) => (id ? globalKey(id) : []));
  const ids = known.verifiedGlobalId ? [known.verifiedGlobalId] : claims;
  const emails = known.emails.flatMap((email) => (email ? emailKey(email) : []));
  const email = data.email ? emailKey(data.email) : null;
  return {
    fills: [
      ...(email && !emails.length ? ['fills_email'] : []),
      ...(phone && !known.phone ? ['fills_phone'] : []),
      ...(globalId && !ids.length ? ['fills_global_id'] : []),
      ...(data.credential && !known.hasCredential ? ['fills_credential'] : []),
    ],
    differs: [
      ...(email && emails.length && !emails.includes(email) ? ['email_differs'] : []),
      ...(phone && known.phone && known.phone !== phone ? ['phone_differs'] : []),
      ...(globalId && ids.length && !ids.includes(globalId) ? ['global_id_differs'] : []),
    ],
  };
}

const yes = (value = '') => /^(yes|y|true)$/i.test(value);
const no = (value = '') => /^(no|n|false)$/i.test(value);

/**
 * Sorts every row of any file. Master Lists and Global reports follow the rules of `sortRows`. The others are
 * matched by an exact ID only, and whatever is missing stays missing: the row waits instead.
 */
export function sortFile(
  source: ImportSource,
  rows: readonly FileRow[],
  members: readonly KnownMember[],
  context: Context,
): Reading[] {
  if (source === 'master_list' || source === 'global_report')
    return sortRows(source, rows, members, context);

  const { byChapterId, byGlobalId, suggest } = createFinder(members);
  const people = new Map(members.map((one) => [one.id, one]));
  const inFile = (field: string, keyOf = referenceKey) => {
    const found = group(rows, ({ data }) => [keyOf(data[field] ?? '')]);
    return (data: Record<string, string>) => (found.get(keyOf(data[field] ?? ''))?.length ?? 0) > 1;
  };
  const repeatedReference = inFile(
    source === 'interim_renewals' ? 'renewalReference' : 'sourceReference',
  );
  const repeatedChapterId = inFile('chapterId');
  const repeatedGlobalId = inFile('globalId', globalKey);
  const repeatedBankReference = inFile('bankReference');
  const renewals = new Map(
    context.renewals?.map((one) => [referenceKey(one.data.renewalReference ?? ''), one]),
  );
  const payments = new Map(
    context.payments?.map((one) => [referenceKey(one.data.sourceReference ?? ''), one]),
  );
  const earlier = new Map(
    context.earlier?.map((one) => [referenceKey(one.sourceReference), one] as const),
  );
  const receipts = group(rows, ({ data }) => [referenceKey(data.receiptNumber ?? '')]);
  /** The same person, day and amount under another reference is probably the same payment written twice. */
  const alike = (memberId: string, paidOn: string, money: RowMoney) =>
    [memberId, paidOn, money.currency, money.amountMinor].join(' ');
  const knownAlike = group(context.earlier ?? [], (one) => [
    alike(one.memberId, one.paidOn, { ...one, period: '' }),
  ]);

  const first = rows.map((row) => read(row));
  if (source !== 'payment_history' && source !== 'opening_balance') return first;

  // A second look, now that every row has its person.
  const key = (reading: Reading) => {
    const money = moneyOf(source, reading.data, context);
    if (!reading.memberId || !money) return null;
    return source === 'opening_balance'
      ? `${reading.memberId} ${money.currency}`
      : alike(reading.memberId, readDate(reading.data.paidOn ?? '', context.format) ?? '', money);
  };
  const open = first.filter(({ result }) => result === 'ready' || result === 'duplicate');
  const twice = group(open, (reading) => [key(reading)]);
  return first.map((reading) => {
    if (reading.result !== 'ready') return reading;
    const same = key(reading)!;
    const again = (twice.get(same)?.length ?? 0) > 1;
    if (source === 'opening_balance')
      return again ? { ...reading, result: 'conflict', reasons: ['second_balance'] } : reading;
    return again || knownAlike.has(same)
      ? { ...reading, result: 'conflict', reasons: ['looks_repeated'] }
      : reading;
  });

  function read({ number, data, broken }: FileRow): Reading {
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
    if (isMoney(source)) problems.push(...moneyProblems(data));
    if (source === 'historic_form') {
      if (repeatedChapterId(data)) problems.push('repeated_chapter_id');
      if (repeatedGlobalId(data)) problems.push('repeated_global_id');
      if (data.phone && !readPhone(data.phone)) problems.push('bad_phone');
    } else if (repeatedReference(data) && source !== 'opening_balance')
      problems.push('repeated_reference');
    if (problems.length) return reading('rejected', { reasons: problems });
    const missing = isMoney(source) ? gapsOf(data) : [];
    if (missing.length) return reading('held', { reasons: missing });
    if (source === 'interim_payments') return readInterimPayment(data, reading);
    if (source === 'interim_unmatched') return readUnmatched(data, reading);

    // Who it is about.
    const [byId] = data.chapterId ? (byChapterId.get(data.chapterId) ?? []) : [];
    const [byGlobal] = data.globalId ? (byGlobalId.get(globalKey(data.globalId)) ?? []) : [];
    const known = byId ?? byGlobal;
    if (byId && byGlobal && byId.id !== byGlobal.id)
      return reading('conflict', { memberId: byId.id, reasons: ['ids_disagree'] });
    if (!known) {
      const candidates = suggest(data);
      const unknownId = data.chapterId && !isInterim(source) ? ['chapter_id_not_known'] : [];
      return candidates.length
        ? reading('duplicate', { reasons: ['may_be_known', ...unknownId], candidates })
        : reading('held', { reasons: ['nobody_found', ...unknownId] });
    }
    const found = { memberId: known.id };
    const names = data.fullName ? compareNames(data.fullName, known.name) : 'same';
    const notes = names === 'close' ? ['name_close'] : [];

    if (source === 'historic_form') {
      if (known.hasAccount) return reading('held', { ...found, reasons: ['has_account'] });
      const { fills, differs } = compareForm(data, known);
      const reasons = [...(names === 'different' ? ['name_differs'] : []), ...differs];
      if (reasons.length) return reading('conflict', { ...found, reasons });
      return reading(fills.length ? 'ready' : 'no_change', { ...found, reasons: fills, notes });
    }

    const money = moneyOf(source, data, context)!;
    if (source === 'payment_history') {
      const paidOn = readDate(data.paidOn!, context.format)!;
      const held = earlier.get(referenceKey(data.sourceReference!));
      if (held)
        return held.amountMinor === money.amountMinor &&
          held.currency === money.currency &&
          held.paidOn === paidOn &&
          (held.receiptNumber ?? '') === (data.receiptNumber ?? '') &&
          people.get(held.memberId)?.id === known.id
          ? reading('no_change', found)
          : reading('conflict', { ...found, reasons: ['reference_differs'] });
      if (context.recorded?.has(referenceKey(data.sourceReference!)))
        return reading('conflict', { ...found, reasons: ['already_recorded'] });
    }
    if (source === 'opening_balance') {
      const held = context.balances?.find(
        (one) =>
          one.memberId === known.id &&
          one.currency === money.currency &&
          one.asAt === context.fileDate,
      );
      if (held)
        return held.amountMinor === money.amountMinor
          ? reading('no_change', found)
          : reading('conflict', { ...found, reasons: ['balance_differs'] });
    }
    if (names === 'different')
      return reading('conflict', { ...found, reasons: ['name_differs'], notes });
    if (source === 'payment_history')
      notes.push(...(data.receiptNumber ? ['receipt_kept'] : ['no_receipt_given']));
    return reading('ready', {
      ...found,
      reasons: [
        source === 'payment_history'
          ? 'earlier_payment'
          : source === 'opening_balance'
            ? 'opening_balance'
            : 'agrees',
      ],
      notes,
    });
  }

  function moneyProblems(data: Record<string, string>): string[] {
    const { amount = '', paidOn = '', currency = '' } = data;
    const minor = readMoney(amount);
    const date = paidOn ? readDate(paidOn, context.format) : null;
    return [
      ...(amount && (minor === null || (minor <= 0n && source !== 'opening_balance'))
        ? ['bad_amount']
        : []),
      ...(currency && !/^[A-Z]{3}$/i.test(currency) ? ['bad_currency'] : []),
      ...(paidOn && !date ? ['bad_date'] : []),
      ...(date && date > context.fileDate ? ['after_file_date'] : []),
    ];
  }
  /** What is not there. Nobody fills it in here. */
  function gapsOf(data: Record<string, string>): string[] {
    const reference = source === 'interim_renewals' ? data.renewalReference : data.sourceReference;
    return [
      ...(source !== 'opening_balance' && !reference ? ['no_reference'] : []),
      ...(!data.amount ? ['no_amount'] : []),
      ...(source !== 'opening_balance' && !data.paidOn ? ['no_date'] : []),
      ...(!data.currency && !context.currency ? ['no_currency'] : []),
      ...(source === 'interim_renewals' && !data.confirmedBy ? ['not_confirmed'] : []),
    ];
  }

  type Make = (result: ImportResult, more?: Partial<Reading>) => Reading;
  function readInterimPayment(data: Record<string, string>, reading: Make): Reading {
    if (!context.renewals) return reading('held', { reasons: ['no_renewals_sheet'] });
    const renewal = renewals.get(referenceKey(data.renewalReference ?? ''));
    if (!renewal) return reading('held', { reasons: ['no_such_renewal'] });
    const memberId = renewal.memberId;
    const bank = referenceKey(data.bankReference ?? '');
    if (bank && context.recorded?.has(bank))
      return reading('conflict', { memberId, reasons: ['already_recorded'] });
    const [finance, president] = [data.financeApproval ?? '', data.presidentApproval ?? ''];
    const waiting = [
      ...(!yes(data.onStatement) ? ['not_on_statement'] : []),
      ...(!data.checkedBy ? ['not_checked'] : []),
      ...(!yes(data.fromUnmatched) && !no(data.fromUnmatched) ? ['unmatched_not_said'] : []),
      ...(yes(data.fromUnmatched) &&
      (!finance || !president || finance.toLowerCase() === president.toLowerCase())
        ? ['needs_two_approvals']
        : []),
      ...(repeatedBankReference(data) ? ['repeated_bank_reference'] : []),
    ];
    const receipt = referenceKey(data.receiptNumber ?? '');
    const wrong = [
      ...(receipt && waiting.length ? ['receipt_too_early'] : []),
      ...(receipt && (receipts.get(receipt)?.length ?? 0) > 1 ? ['receipt_repeated'] : []),
      ...(data.counted && yes(data.counted) !== !waiting.length ? ['counted_differs'] : []),
    ];
    if (wrong.length) return reading('conflict', { memberId, reasons: [...wrong, ...waiting] });
    if (waiting.length) return reading('held', { memberId, reasons: waiting });
    return reading('ready', {
      memberId,
      reasons: ['agrees'],
      notes: [
        receipt ? 'receipt_kept' : 'no_receipt_yet',
        ...(memberId ? [] : ['person_not_settled']),
      ],
    });
  }
  function readUnmatched(data: Record<string, string>, reading: Make): Reading {
    const status = (data.unmatchedStatus ?? '').toLowerCase();
    if (status !== 'matched')
      return reading('held', {
        reasons: [status === 'refund requested' ? 'refund_requested' : 'still_open'],
      });
    if (!context.payments) return reading('held', { reasons: ['no_payments_sheet'] });
    const moved = payments.get(referenceKey(data.movedTo ?? ''));
    if (!moved) return reading('conflict', { reasons: ['moved_not_found'] });
    if (readMoney(moved.data.amount ?? '') !== readMoney(data.amount!))
      return reading('conflict', { reasons: ['moved_differs'] });
    if (!yes(moved.data.fromUnmatched))
      return reading('conflict', { reasons: ['moved_not_marked'] });
    return reading('ready', { memberId: moved.memberId, reasons: ['agrees'] });
  }
}

export type Said = {
  decision: 'same_person' | 'new_person' | 'leave_out';
  memberId: string | null;
  reason?: string;
};
export type Plan = {
  outcome:
    | 'member_created'
    | 'chapter_id_added'
    | 'global_id_linked'
    | 'status_recorded'
    | 'details_added'
    | 'payment_recorded'
    | 'balance_recorded'
    | 'renewal_recorded'
    | 'unmatched_listed'
    | 'no_change'
    | 'left_out';
  why?: string;
  memberId?: string | null;
};

/** Money whose owner nobody knows yet. It is kept on a list and counts for nobody. */
const listedReasons: ReadonlySet<string> = new Set(['still_open', 'refund_requested']);

/** What an approval will do with one row. Anything that is not plain is left out. */
export function planRow(
  source: ImportSource,
  row: Pick<Reading, 'result' | 'memberId' | 'reasons'>,
  said?: Said,
): Plan {
  if (said?.decision === 'leave_out')
    return { outcome: 'left_out', why: 'decided', memberId: row.memberId };
  if (row.result === 'no_change') return { outcome: 'no_change', memberId: row.memberId };
  const known: Partial<Record<ImportSource, Plan['outcome']>> = {
    global_report: 'status_recorded',
    historic_form: 'details_added',
    payment_history: 'payment_recorded',
    opening_balance: 'balance_recorded',
    interim_renewals: 'renewal_recorded',
    interim_payments: 'payment_recorded',
    // Settled there, and already counted as the payment it moved to.
    interim_unmatched: 'no_change',
  };
  if (source === 'interim_unmatched' && listedReasons.has(row.reasons.join()))
    return { outcome: 'unmatched_listed' };
  if (row.result === 'ready')
    return source === 'master_list'
      ? { outcome: 'member_created' }
      : { outcome: known[source]!, memberId: row.memberId };
  if (said?.decision === 'new_person') return { outcome: 'member_created' };
  if (said?.decision === 'same_person')
    return {
      outcome:
        source === 'master_list'
          ? 'chapter_id_added'
          : source === 'global_report' && said.memberId !== row.memberId
            ? 'global_id_linked'
            : known[source]!,
      memberId: said.memberId,
    };
  return { outcome: 'left_out', why: row.result, memberId: row.memberId };
}
