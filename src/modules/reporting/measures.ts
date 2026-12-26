import { getEducationMeasures } from '@/modules/education';
import { getFinanceMeasures, type Period } from '@/modules/finance';
import { getMembershipMeasures, getRenewalMeasure } from '@/modules/identity';
import type { Database } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { fewestPeople } from './figures';

export type Measured =
  | { kind: 'share'; part: number; whole: number }
  | { kind: 'few' }
  | { kind: 'days'; days: number; of: number };
/** Undefined: the portal cannot measure this. Null: it can, but there are no records yet. */
export type MeasureValue = Measured | null | undefined;

/**
 * The measures of proposal section 11. Baselines and targets are ICF Nigeria's to set (D29), so there is no field
 * for them here: a number may appear only with the decision that agreed it.
 */
export interface Measure {
  key: string;
  label: string;
  means: string;
  owner: string;
  /** Why there is no value, for a measure that the portal cannot take. */
  missing?: string;
  period?: 'now' | 'chosen';
}

const membership = 'Membership Director';
const finance = 'Finance Director';
const education = 'Education Director';

export const measures: readonly Measure[] = [
  {
    key: 'identified',
    label: 'Payments with a known member and purpose',
    means:
      'Payments of the period with money on an invoice, out of those payments and the bank transfers of the period that have no owner. It counts payments, not amounts, and all purposes, not only dues.',
    owner: finance,
    period: 'chosen',
  },
  {
    key: 'unmatched',
    label: 'Transfers without an owner',
    means: 'Bank transfers that nobody has matched, out of all of them on the added statements.',
    owner: finance,
    period: 'now',
  },
  {
    key: 'resolution',
    label: 'Time to resolve a transfer',
    means:
      'Days from the bank day to the recorded payment, for transfers recorded in the period. Half took this long or less.',
    owner: finance,
    period: 'chosen',
  },
  {
    key: 'tier',
    label: 'Payments at the correct tier',
    means: 'Dues paid at the tier that fits the evidence.',
    owner: finance,
    missing:
      'The portal chooses the tier itself, so its own records cannot show a wrong one. It needs a check by hand.',
  },
  {
    key: 'reconciliation',
    label: 'Time spent on reconciliation',
    means: 'Hours that Finance spends on agreeing payments with the bank.',
    owner: finance,
    missing: 'The portal does not record working time. Finance has to note it.',
  },
  {
    key: 'profiles',
    label: 'Complete profiles',
    means: 'Active members with every suggested part of the profile, out of all active members.',
    owner: membership,
    period: 'now',
  },
  {
    key: 'onboarding',
    label: 'Time to become a member',
    means:
      'Days from sending the application to the start of the membership, for memberships that started in the period. Half took this long or less.',
    owner: membership,
    period: 'chosen',
  },
  {
    key: 'renewal',
    label: 'Renewal conversion',
    means:
      'Active and lapsed members who have renewed, out of all of them, for the open membership years.',
    owner: membership,
    period: 'now',
  },
  {
    key: 'certificates',
    label: 'Time to issue a certificate',
    means:
      'Days from the end of the event to the first finished certificate, for events that start in the period. Half took this long or less. A correction does not count.',
    owner: education,
    period: 'chosen',
  },
  {
    key: 'attendance',
    label: 'Attendance exceptions',
    means:
      'Rows that still need an answer, out of all rows of the attendance reports in use, for events that start in the period.',
    owner: education,
    period: 'chosen',
  },
  {
    key: 'errors',
    label: 'System errors and open support questions',
    means: 'Errors in the portal, and questions from members that nobody has answered.',
    owner: 'IT administrator',
    missing: 'Monitoring and a support list are not set up yet.',
  },
];

const share = ({ part, whole }: { part: number; whole: number }): MeasureValue =>
  whole > 0 ? { kind: 'share', part, whole } : null;
const days = ({ n, days }: { n: number; days: number | null }): MeasureValue =>
  n > 0 && days !== null ? { kind: 'days', days: Math.round(days * 10) / 10, of: n } : null;

/** Values from real records only. Each function checks the reader for itself. */
export async function readMeasures(
  db: Database,
  actor: Actor,
  period: Period,
): Promise<Record<string, MeasureValue>> {
  const [money, people, renewal, events] = await Promise.all([
    getFinanceMeasures(db, actor, period),
    getMembershipMeasures(db, actor, period),
    getRenewalMeasure(db, actor),
    getEducationMeasures(db, actor, period),
  ]);
  const values: Record<string, MeasureValue> = {
    identified: share(money.identified),
    unmatched: share(money.unmatched),
    resolution: days(money.resolution),
    profiles: share(people.profiles),
    onboarding: days(people.onboarding),
    renewal: share(renewal),
    certificates: days(events.issuing),
    attendance: share(events.rows),
  };
  // The same rule as on the Board overview, or this page would show what that one hides.
  if (decide(actor, 'board_overview:view') === 'allowed')
    for (const [key, value] of Object.entries(values))
      if (value?.kind === 'share' && value.whole < fewestPeople) values[key] = { kind: 'few' };
  return values;
}
