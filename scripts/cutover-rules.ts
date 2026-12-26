import type { BackupStatus } from './backup-status';

/** What the move brings in. A Global report comes again and again, so only that one may repeat after the start. */
export const parts = {
  'master-list': 'master_list',
  'old-forms': 'historic_form',
  'global-report': 'global_report',
  'earlier-payments': 'payment_history',
  'opening-balances': 'opening_balance',
  'january-register': 'interim_renewals',
} as const;
export type Part = keyof typeof parts;
export const isPart = (name: string): name is Part => Object.hasOwn(parts, name);

/** What people did that a restore would lose, or that shows the portal is in use. */
export type Use = {
  invitations: number;
  members: number;
  applications: number;
  payments: number;
  memberships: number;
  accounts: number;
};
export const useNames: Record<keyof Use, string> = {
  invitations: 'invitations sent',
  members: 'members who opened their record',
  applications: 'applications',
  payments: 'payments',
  memberships: 'memberships started',
  accounts: 'people who chose a password',
};
const used = (use: Use, names = Object.keys(use) as (keyof Use)[]) =>
  names.filter((name) => use[name] > 0).map((name) => `${use[name]} ${useNames[name]}`);

export type CutoverFacts = {
  environment: 'development' | 'test' | 'staging' | 'production';
  added: { part: Part; on: string }[];
  /** Files that were added and are neither approved nor cancelled. */
  openImports: number;
  use: Use;
  backupHours?: number;
  settings: Record<string, string>;
  /** From the checklist: see tests/release/cutover.ts. */
  open: string[];
};

/** Officers have accounts before the first day, so accounts alone do not mean that members use it. */
export const isLive = ({ use }: Pick<CutoverFacts, 'use'>) =>
  used({ ...use, accounts: 0 }).length > 0;

const needed = {
  EMAIL_MODE: 'email',
  STORAGE_MODE: 'file storage',
  SCAN_MODE: 'the virus scanner',
};

/** Every reason against starting the window. An empty list lets a person go on. It starts nothing. */
export function reasonsAgainstImport(
  way: 'first' | 'remaining',
  asked: Part[],
  facts: CutoverFacts,
): string[] {
  const { settings, use, backupHours } = facts;
  const once = facts.added.filter(({ part }) => part !== 'global-report');
  // The lists may come again in the window: rows already held change nothing. These two exist once.
  const single = ['opening-balances', 'january-register'];
  const repeated =
    way === 'first'
      ? once.filter(({ part }) => single.includes(part))
      : once.filter(({ part }) => asked.includes(part));
  return [
    facts.environment !== 'production' &&
      `This is ${facts.environment}: a rehearsal, never the move`,
    way === 'first' &&
      isLive(facts) &&
      `Release 1A is in use (${used({ ...use, accounts: 0 }).join(', ')}). Only what was never moved may follow: use "remaining"`,
    way === 'remaining' && !isLive(facts) && 'Nobody uses Release 1A yet: use "first"',
    way === 'remaining' && !asked.length && 'Name the parts that were approved',
    ...repeated.map(({ part, on }) => `${part} was added on ${on}. It is never added again`),
    facts.openImports > 0 &&
      `${facts.openImports} files are neither approved nor cancelled. Settle them first`,
    !(backupHours !== undefined && backupHours >= 0 && backupHours <= 2) &&
      'There is no whole backup of the last two hours',
    ...Object.entries(needed).map(
      ([name, what]) => settings[name] === 'disabled' && `${name}: ${what} is switched off`,
    ),
    ...['IMPORTS_MODE', 'HISTORY_MODE'].map(
      (name) => settings[name] !== 'open' && `${name} is closed, so nothing can be added`,
    ),
    ...['INVITATIONS_MODE', 'APPLICATIONS_MODE'].map(
      (name) => settings[name] !== 'closed' && `${name} must be closed until the totals are signed`,
    ),
    settings.PAYMENTS_MODE !== 'disabled' &&
      way === 'first' &&
      'PAYMENTS_MODE must be disabled until the totals are signed',
    ...facts.open,
  ].filter((reason): reason is string => Boolean(reason));
}

/** Every reason against inviting the first members. */
export function reasonsAgainstInviting(facts: CutoverFacts): string[] {
  return [
    facts.environment !== 'production' &&
      `This is ${facts.environment}: a rehearsal, never the move`,
    !facts.added.some(({ part }) => part === 'master-list') && 'No Master List was added',
    facts.openImports > 0 &&
      `${facts.openImports} files are neither approved nor cancelled. Settle them first`,
    facts.settings.EMAIL_MODE === 'disabled' && 'EMAIL_MODE: email is switched off',
    ...facts.open,
  ].filter((reason): reason is string => Boolean(reason));
}

/** When a backup was made, from its name. */
export function timeOfBackup(name: string, environment: string): Date | null {
  const found = /^icf-(\w+)-(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z-[a-z0-9]{6}$/.exec(name);
  if (!found || found[1] !== environment) return null;
  const [, , year, month, day, hour, minute, second] = found;
  const time = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  return Number.isNaN(time.getTime()) ? null : time;
}

/** Going back as a whole loses everything since that backup. `since` counts only what happened after it. */
export function reasonsAgainstGoingBack(since: Date | null, use: Use): string[] {
  if (!since) return ['That is not the name of a backup of this environment'];
  const lost = used(use);
  return lost.length
    ? [`It would lose what people did since: ${lost.join(', ')}. Correct single records instead`]
    : [];
}

export const hoursSince = (status: BackupStatus, now = Date.now()) =>
  status.goodAt && !status.problem ? (now - Date.parse(status.goodAt)) / 3_600_000 : undefined;
