import type {
  AttemptStatus,
  BankState,
  ClosureFinding,
  CorrectionKind,
  CorrectionState,
  CycleState,
  DifferenceKind,
  EntryKind,
  EvidenceHold,
  EvidenceSort,
  ExceptionReason,
  FeePurpose,
  FinanceProblem,
  InvoiceHold,
  NoticeHold,
  NoticeOutcome,
  PayoutLineKind,
  PostingHold,
  ScheduleProblem,
  ScheduleState,
  TransferState,
} from '@/modules/finance';
import type { ActivationHold, RenewalHold } from '@/modules/identity';
import type { Tone } from '@/ui/status';

export const purposeNames: Record<FeePurpose, string> = {
  membership: 'Annual dues, new members',
  renewal: 'Annual dues, renewing members',
  joining: 'Joining fee, new members',
  event: 'Event',
  other: 'Something else',
};
export const globalConditionNames = {
  not_claimed: 'Not a member of ICF Global',
  valid: 'Valid',
  expired: 'Expired',
} as const;

export const stateNames: Record<ScheduleState, string> = {
  draft: 'Draft',
  waiting: 'Waiting for approval',
  in_force: 'In force',
  later: 'Approved, starts later',
  ended: 'Ended',
  retired: 'Stopped',
};
export const stateTones: Record<ScheduleState, Tone> = {
  draft: 'neutral',
  waiting: 'warning',
  in_force: 'success',
  later: 'info',
  ended: 'neutral',
  retired: 'neutral',
};
export const scheduleProblemWords: Record<ScheduleProblem, string> = {
  no_fees: 'Add at least one fee.',
  no_due_rule: 'Say when invoices are due: a fixed day, or days after the invoice is issued.',
  no_year: 'Dues need a membership year with a first and a last day.',
  year_without_dues: 'Remove the membership year, or add annual dues. Other fees have no year.',
  tier_missing: 'Every dues fee needs a tier, and annual dues need an ICF Global condition.',
  tier_not_needed: 'A tier or an ICF Global condition is on a fee that does not use one.',
  shared_conditions: 'Two tiers have the same condition, so the portal could not choose one.',
  joining_without_dues: 'A joining fee has no annual dues for new members with the same tier.',
  zero_fee: 'A fee of zero is not allowed until ICF Nigeria decides its rule (D07).',
};

const evidence: Record<EvidenceHold, string> = {
  global_unknown: 'Nothing shows whether this person is a member of ICF Global.',
  global_claimed: 'The ICF Global membership is only claimed. Membership must verify it first.',
  global_unclear: 'The ICF Global evidence is unclear. Membership must check it.',
  global_out_of_date: 'The ICF Global evidence has run out. Membership must record newer evidence.',
};
/** Why dues cannot be invoiced yet, and who can change that. */
export const invoiceHoldWords: Record<InvoiceHold, string> = {
  ...evidence,
  no_fees: 'No approved fee for this is in force today.',
  not_approved: 'There is no approved application behind this pending record.',
  ended: 'The membership is suspended or closed.',
  joined: 'This record was joined to another. Use the record that was kept.',
  no_tier: 'No approved tier fits the evidence.',
  several_tiers: 'More than one approved tier fits the evidence.',
  already_invoiced: 'Dues for this membership year were already invoiced.',
  in_register:
    'The January register already asked this person for the dues of this year. Nobody is billed twice.',
  has_term: 'This person already has a membership period in this year.',
  due_date_passed: 'The due date in the approved fees has passed. A new version is needed.',
};
/** What a pending member still needs before the membership becomes active. */
export const activationHoldWords: Record<ActivationHold, string> = {
  closed: 'Activation is closed until ICF Nigeria approves its rules.',
  joined: 'This record was joined to another.',
  not_approved: 'An approved application.',
  evidence: 'Clear evidence about ICF Global.',
  no_invoice: 'A dues invoice.',
  not_settled: 'Verified payment of the whole dues invoice.',
  tier_changed: 'A review: the evidence now leads to another tier than the invoice.',
  no_chapter_id: 'A Chapter ID. New ones wait for ICF Nigeria to decide the format.',
  term_over: 'A review: the membership year on the invoice has ended.',
  has_term: 'A review: a membership period is already recorded for that year.',
};

/** Why settled renewal dues have not renewed a membership. */
export const renewalHoldWords: Record<RenewalHold, string> = {
  closed: 'Renewals are closed until ICF Nigeria approves its rules.',
  joined: 'This record was joined to another.',
  ended: 'The membership is suspended or closed.',
  evidence: 'Newer ICF Global evidence is not clear.',
  tier_changed: 'Newer evidence leads to another tier than the invoice.',
  term_over: 'The membership year on the invoice has ended.',
  has_term: 'A membership period is already recorded for that year.',
};

export const cycleStateNames: Record<CycleState, string> = {
  draft: 'Draft',
  waiting: 'Waiting for approval',
  approved: 'Approved',
  retired: 'Stopped or replaced',
};
export const cycleStateTones: Record<CycleState, Tone> = {
  draft: 'neutral',
  waiting: 'warning',
  approved: 'success',
  retired: 'neutral',
};

export const attemptStateNames: Record<AttemptStatus, string> = {
  started: 'Opening',
  pending: 'In progress',
  verified: 'Confirmed by the provider',
  mismatched: 'Held, does not agree',
  failed: 'Failed',
  expired: 'Expired',
};
export const attemptStateTones: Record<AttemptStatus, Tone> = {
  started: 'neutral',
  pending: 'neutral',
  verified: 'success',
  mismatched: 'danger',
  failed: 'neutral',
  expired: 'neutral',
};

/** Why confirmed money was not recorded by itself. */
export const postingHoldWords: Record<PostingHold, string> = {
  not_issued: 'The provider confirmed this payment, but the invoice was cancelled in the meantime.',
  over_balance:
    'The provider confirmed this payment, but the invoice owes less than was paid. It may have been paid twice.',
};
export const noticeHoldWords: Record<NoticeHold, string> = {
  ...postingHoldWords,
  unknown_reference:
    'The notice is signed, but the portal never started a payment with this reference. Look for it at the provider.',
  mismatched: 'The provider reported another amount or currency than the invoice.',
  not_confirmed:
    'The notice says that it was paid, but the provider did not confirm it when asked.',
  correction:
    'It is about money that goes back or is disputed. Nothing changed. Check it at the provider, then ask for a correction of the payment.',
};
export const noticeOutcomeNames: Record<NoticeOutcome, string> = {
  received: 'Waiting for the provider',
  posted: 'Recorded',
  ignored: 'Nothing to do',
  held: 'Held',
  resolved: 'Dealt with',
};
export const noticeOutcomeTones: Record<NoticeOutcome, Tone> = {
  received: 'neutral',
  posted: 'success',
  ignored: 'neutral',
  held: 'danger',
  resolved: 'success',
};
export const noticeKindName = (kind: string) =>
  kind === 'charge.success'
    ? 'A payment'
    : /^refund/.test(kind)
      ? 'A refund'
      : /dispute|chargeback/.test(kind)
        ? 'A dispute'
        : 'Something else';

export const correctionKindNames: Record<CorrectionKind, string> = {
  refund: 'Refund',
  chargeback: 'Chargeback',
  reversal: 'Reversal',
};
export const correctionStateNames: Record<CorrectionState, string> = {
  waiting: 'Waiting for approval',
  approved: 'Approved, refund not made yet',
  posted: 'Recorded',
  refused: 'Refused',
  withdrawn: 'Withdrawn',
  cancelled: 'Stopped, not made',
};
export const correctionStateTones: Record<CorrectionState, Tone> = {
  waiting: 'warning',
  approved: 'warning',
  posted: 'success',
  refused: 'neutral',
  withdrawn: 'neutral',
  cancelled: 'neutral',
};
export const exceptionNames: Record<ExceptionReason, string> = {
  mismatched: 'Does not agree',
  over_balance: 'More than the invoice owes',
  not_issued: 'The invoice was cancelled',
  unknown_reference: 'Reference not known',
  not_confirmed: 'Not confirmed',
  correction: 'Refund or dispute',
  credit: 'Credit not applied',
};
export const closureFindingNames: Record<ClosureFinding, string> = {
  returned: 'The provider returned the money',
  not_received: 'No money arrived',
  not_ours: 'It does not belong to ICF Nigeria',
};
export const entryNames: Record<EntryKind, string> = {
  invoice_issued: 'Invoice issued',
  invoice_voided: 'Invoice cancelled',
  payment: 'Payment received',
  receipt: 'Payment applied, with a receipt',
  exemption: 'Balance excused',
  refund: 'Refund',
  chargeback: 'Money taken back by the bank',
  reversal: 'Payment taken off the invoice',
};

export const financeProblems: Record<FinanceProblem, string> = {
  not_allowed: 'You cannot do this.',
  closed: 'Invoices are closed until ICF Nigeria approves its fees and terms.',
  renewals_closed: 'Renewals are closed until ICF Nigeria approves its dates and rules.',
  payments_closed: 'Online payment is not open here yet.',
  confirmation_needed: 'Confirm that it is you, then try again.',
  invalid_input: 'Check each field. Something is missing or does not fit.',
  invalid_amount: 'Write the amount in naira, such as 1500 or 1,500.50. It cannot be zero.',
  not_found: 'This no longer exists. Reload the page.',
  not_open: 'This was already settled or sent. Reload the page.',
  changed: 'Something changed since you looked. Check it again before you go on.',
  code_used: 'Another fee in this schedule has that code.',
  incomplete: 'The schedule is not complete. See what is missing.',
  own_request: 'Someone who did not prepare this must decide.',
  own_record: 'You cannot do this for your own record.',
  overlaps: 'Another approved schedule covers the same fee on the same days.',
  starts_too_early:
    'This replaces fees that are in force, so its first day must be today or later. Return it for a new date.',
  held: 'This is held, so nothing was issued.',
  mixed_schedules: 'These fees come from different schedules. Issue one invoice for each.',
  no_lines: 'Choose at least one fee and say how many.',
  has_money: 'Money was applied to this invoice, so it cannot be voided.',
  payment_waiting: 'An online payment for this invoice is on its way. Wait until it is settled.',
  already_replaced: 'This invoice already has a replacement.',
  corrections_closed:
    'Instalments and corrections are closed until ICF Nigeria approves its rules (D07).',
  correction_open: 'This payment already has a correction that is not finished.',
  several_invoices:
    'This payment covers several invoices, so only its credit can go back. For anything else, ask for a reversal of all of it first.',
  too_much: 'That is more than is left of this payment.',
  reference_used: 'That reference was already used for another correction. Check for a duplicate.',
  invalid_file: 'That file cannot be used. Add it again.',
  invalid_day: 'Give the day it happened: not before the payment, and not in the future.',
  invalid_parts:
    'The parts must add up to the balance exactly, in date order, with the first day today or later.',
  transfers_closed:
    'Bank transfers are closed until ICF Nigeria ratifies who proposes and who approves (D08, D27).',
  unreadable_statement: 'The file cannot be read as a table. Save it again as "CSV UTF-8".',
  statement_headings:
    'The first row must hold exactly these headings: Date, Description, Reference, Money in, Money out.',
  statement_columns:
    'The columns do not fit this file. Choose a day, a description, and either two amount columns or one. Use each column once.',
  statement_row:
    'One row is not clear, so nothing was added. It needs a day, a description, and an amount in or out, not both.',
  statement_days:
    'The days do not fit. Every line must be inside the period, and the last day must be over.',
  statement_balance:
    'The opening balance and the lines do not lead to the closing balance, so nothing was added.',
  statement_conflict:
    'An earlier statement of this account has other lines for the same day, so nothing was added. Find out which file is right.',
  same_statement: 'This exact file was already added.',
  nothing_new: 'Every line in this file was already added.',
  file_not_ready: 'A file is still being checked, or cannot be opened. Try again in a minute.',
  same_evidence: 'This exact document already has a number. Use that one.',
  evidence_changed: 'A piece of evidence was replaced by a newer version. Use the newest one.',
  evidence_needed: 'Choose at least one piece of evidence.',
  invalid_person: 'That person does not prepare transfers.',
  assigned_elsewhere: 'This transfer was given to somebody else.',
  online_payment:
    'The bank text names an online payment, so this money is already followed there. It cannot be matched again.',
  in_register: 'The January register already counted this money. It cannot be matched again.',
  lookalike:
    'Another bank line looks the same. Say why this is not the same money before you go on.',
  unbalanced: 'The shares and the credit must equal the transfer exactly.',
  invoice_not_open: 'An invoice does not exist or was cancelled.',
  share_too_much: 'A share is more than its invoice owes today.',
  part_not_agreed:
    'A share is less than its invoice owes, and no instalments were approved for that invoice.',
  already_decided: 'You or your office already decided on this. Another person must do the rest.',
  out_of_date:
    'An invoice changed since this was proposed, so nothing was recorded. The proposal went back to Finance.',
  reconciliation_closed:
    'Payouts and differences are closed until ICF Nigeria names who agrees to a difference (D30).',
  payout_headings:
    'The first row must hold exactly these headings: Reference, Paid on, Kind, Currency, Gross, Fees, Net.',
  payout_row:
    'One row is not clear, so nothing was added. Gross without fees must be net, every row needs the same currency, and each reference comes once.',
  payout_totals: 'The rows do not add up to the totals you wrote, so nothing was added.',
  payout_days:
    'The days do not fit. No payment can be later than its payout, and no payout can be in the future.',
  payout_known: 'A payout with that reference was already added.',
  same_payout_file: 'This exact file was already added.',
  payout_line_known: 'A row was already counted in an earlier payout, so nothing was added.',
  payout_bank:
    'That bank line does not fit: it needs the same net amount and currency, a day that is not before the payout, and it cannot be in use.',
  payout_note:
    'The bank does not name this payout on that line. Say how you know that they belong together.',
  no_difference: 'There is no such difference any more. Reload the page.',
  long_period: 'Give a first and a last day, at most a year apart.',
};

export const transferStateNames: Record<TransferState, string> = {
  unallocated: 'Unallocated',
  returned: 'Unallocated, sent back',
  waiting: 'Waiting for approval',
  recorded: 'Recorded',
  payout: 'Provider payout',
  register: 'In the January register',
};
export const transferStateTones: Record<TransferState, Tone> = {
  unallocated: 'warning',
  returned: 'warning',
  waiting: 'info',
  recorded: 'success',
  payout: 'neutral',
  register: 'neutral',
};
export const evidenceSortNames: Record<EvidenceSort, string> = {
  transfer_slip: 'Transfer slip',
  payer_letter: 'Letter or email from the payer',
  bank_advice: 'Advice from the bank',
  other: 'Something else',
};

export const bankStateTones: Record<BankState, Tone> = {
  in_bank: 'success',
  paid_out: 'info',
  differs: 'danger',
  not_paid_out: 'neutral',
};
export const payoutLineKindNames: Record<PayoutLineKind, string> = {
  payment: 'Payment',
  refund: 'Refund',
  dispute: 'Dispute',
  other: 'Something else',
};
/** What the difference means, and where to look first. */
export const differenceWords: Record<DifferenceKind, string> = {
  payment_unknown:
    'The provider paid out money for a payment that the portal has not recorded. Look for the reference in online payments and payment notices, and at the provider.',
  payment_amount:
    'The provider paid out another amount or currency than the portal recorded. The recorded payment does not change.',
  payment_day:
    'The report gives another day than the provider gave when it confirmed the payment. The money agrees.',
  return_unknown:
    'The provider took money back, but no refund or chargeback with this reference is recorded. If it is real, ask for a correction of the payment first.',
  return_amount: 'The provider took back another amount than the recorded refund or chargeback.',
  other_line: 'This line is not a payment, a refund or a dispute. Ask the provider what it is for.',
  payment_missing:
    'The provider confirmed this payment and has since paid out later ones, but this one is in no payout.',
  payout_missing:
    'The provider reported this payout, but no bank line was agreed with it, and a bank statement already goes past its day.',
  bank_unknown:
    'A bank line was marked as a payout of the provider, but no payout report was added for it.',
};
