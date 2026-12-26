import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';
import {
  hoursSince,
  isLive,
  isPart,
  reasonsAgainstGoingBack,
  reasonsAgainstImport,
  reasonsAgainstInviting,
  timeOfBackup,
  type CutoverFacts,
  type Use,
} from '../../scripts/cutover-rules';
import {
  actions,
  approvals,
  cutoverItems,
  openFor,
  writeCutover,
  type Action,
  type CutoverItem,
} from '../release/cutover';
import type { SignOff } from '../release/gate';
import { mistakes, readFacts, rehearsalOf, type Facts } from '../release/readiness';
import { kept, type Results } from '../uat/register';

const nobody: Use = {
  invitations: 0,
  members: 0,
  applications: 0,
  payments: 0,
  memberships: 0,
  accounts: 4,
};
/** A server on which nothing speaks against the window. */
const ready = (more: Partial<CutoverFacts> = {}): CutoverFacts => ({
  environment: 'production',
  added: [],
  openImports: 0,
  use: nobody,
  backupHours: 0.5,
  settings: {
    EMAIL_MODE: 'live',
    STORAGE_MODE: 'live',
    SCAN_MODE: 'live',
    IMPORTS_MODE: 'open',
    HISTORY_MODE: 'open',
    INVITATIONS_MODE: 'closed',
    APPLICATIONS_MODE: 'closed',
    PAYMENTS_MODE: 'disabled',
  },
  open: [],
  ...more,
});
const set = (name: string, value: string) =>
  ready({ settings: { ...ready().settings, [name]: value } });
const live = { ...nobody, invitations: 3, members: 2 };

describe('the start of the window (MIG-04)', () => {
  it('has nothing against it only when everything is there', () => {
    expect(reasonsAgainstImport('first', [], ready())).toEqual([]);
    expect(reasonsAgainstImport('remaining', ['old-forms'], ready({ use: live }))).toEqual([]);
  });

  it.each<[string, CutoverFacts, RegExp]>([
    ['another environment', ready({ environment: 'staging' }), /rehearsal, never the move/],
    ['members who use it', ready({ use: live }), /in use \(3 invitations sent, 2 members/],
    ['one payment', ready({ use: { ...nobody, payments: 1 } }), /in use \(1 payments\)/],
    ['a file that waits', ready({ openImports: 2 }), /2 files are neither/],
    ['no backup', ready({ backupHours: undefined }), /no whole backup/],
    ['an old backup', ready({ backupHours: 2.1 }), /no whole backup/],
    ['a backup from the future', ready({ backupHours: -1 }), /no whole backup/],
    ['no email', set('EMAIL_MODE', 'disabled'), /EMAIL_MODE/],
    ['no storage', set('STORAGE_MODE', 'disabled'), /STORAGE_MODE/],
    ['no scanner', set('SCAN_MODE', 'disabled'), /SCAN_MODE/],
    ['closed imports', set('IMPORTS_MODE', 'closed'), /IMPORTS_MODE is closed/],
    ['closed history', set('HISTORY_MODE', 'closed'), /HISTORY_MODE is closed/],
    ['open invitations', set('INVITATIONS_MODE', 'open'), /INVITATIONS_MODE must be closed/],
    ['open applications', set('APPLICATIONS_MODE', 'open'), /APPLICATIONS_MODE must be closed/],
    ['open payment', set('PAYMENTS_MODE', 'live'), /PAYMENTS_MODE must be disabled/],
    ['an open item', ready({ open: ['CO-01 Domain'] }), /CO-01/],
    [
      'a register that is in',
      ready({ added: [{ part: 'january-register', on: '2027-02-01' }] }),
      /january-register was added on 2027-02-01. It is never added again/,
    ],
    [
      'balances that are in',
      ready({ added: [{ part: 'opening-balances', on: '2027-02-01' }] }),
      /opening-balances was added/,
    ],
  ])('is stopped by %s', (_, facts, reason) => {
    const found = reasonsAgainstImport('first', [], facts);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(reason);
  });

  it('lets a list come again in the window, because rows already held change nothing', () => {
    const added = [{ part: 'master-list', on: '2027-02-01' }] as const;
    expect(reasonsAgainstImport('first', [], ready({ added: [...added] }))).toEqual([]);
  });

  it('never repeats a part of Release 1A once it is in use, except a new Global report', () => {
    const facts = ready({
      use: live,
      added: [
        { part: 'master-list', on: '2027-02-01' },
        { part: 'earlier-payments', on: '2027-02-01' },
        { part: 'global-report', on: '2027-02-01' },
      ],
    });
    const against = (...asked: Parameters<typeof reasonsAgainstImport>[1]) =>
      reasonsAgainstImport('remaining', asked, facts);
    expect(against('master-list')).toEqual([
      'master-list was added on 2027-02-01. It is never added again',
    ]);
    expect(against('earlier-payments', 'old-forms')).toHaveLength(1);
    expect(against('global-report')).toEqual([]);
    expect(against()).toEqual(['Name the parts that were approved']);
    expect(reasonsAgainstImport('remaining', ['old-forms'], ready())).toEqual([
      'Nobody uses Release 1A yet: use "first"',
    ]);
    // It is in use, so its payments may be open.
    expect(
      reasonsAgainstImport('remaining', ['old-forms'], {
        ...set('PAYMENTS_MODE', 'live'),
        use: live,
      }),
    ).toEqual([]);
  });

  it('does not take the accounts of officers for members', () => {
    expect(isLive({ use: nobody })).toBe(false);
    for (const name of ['invitations', 'members', 'applications', 'payments', 'memberships'])
      expect(isLive({ use: { ...nobody, [name]: 1 } }), name).toBe(true);
    expect([isPart('old-forms'), isPart('toString'), isPart('payments')]).toEqual([
      true,
      false,
      false,
    ]);
  });
});

describe('invitations and the way back (MIG-04)', () => {
  it('invites only after a Master List, with nothing waiting and email on', () => {
    const added = [{ part: 'master-list' as const, on: '2027-02-01' }];
    expect(reasonsAgainstInviting(ready({ added }))).toEqual([]);
    expect(reasonsAgainstInviting(ready())).toEqual(['No Master List was added']);
    for (const more of [
      { environment: 'staging' as const },
      { openImports: 1 },
      { open: ['x'] },
      set('EMAIL_MODE', 'disabled'),
    ])
      expect(reasonsAgainstInviting({ ...ready(), ...more, added })).toHaveLength(1);
  });

  it('reads the time only from the name of a backup of this environment', () => {
    const name = 'icf-production-20270201T081530Z-ab12cd';
    expect(timeOfBackup(name, 'production')?.toISOString()).toBe('2027-02-01T08:15:30.000Z');
    for (const wrong of [
      name.replace('production', 'staging'),
      name.replace('20270201', '20271301'),
      `../${name}`,
      '',
    ])
      expect(timeOfBackup(wrong, 'production'), wrong).toBeNull();
  });

  it('refuses the way back as soon as anybody did something', () => {
    const since = new Date();
    const none = { ...nobody, accounts: 0 };
    expect(reasonsAgainstGoingBack(since, none)).toEqual([]);
    for (const name of Object.keys(none))
      expect(reasonsAgainstGoingBack(since, { ...none, [name]: 1 })[0], name).toMatch(
        /would lose what people did/,
      );
    expect(reasonsAgainstGoingBack(null, none)[0]).toMatch(/not the name of a backup/);
  });

  it('counts only a whole backup', () => {
    const now = Date.parse('2027-02-01T10:00:00Z');
    const status = { triedAt: '', goodAt: '2027-02-01T09:00:00Z' };
    expect(hoursSince(status, now)).toBe(1);
    expect(hoursSince({ ...status, problem: 'files_missing' }, now)).toBeUndefined();
    expect(hoursSince({ triedAt: '' }, now)).toBeUndefined();
  });
});

describe('the checklist of the move', () => {
  const read = (file: string) => readFileSync(file, 'utf8');
  const now = readFacts(
    read('docs/gate-0.md'),
    read('docs/traceability.csv'),
    rehearsalOf(JSON.parse(read(kept)) as Results, '1A'),
  );
  const facts: Facts = { ...now, decisions: new Map([['D01', true]]), accepted: new Map() };
  const met: CutoverItem = {
    ...cutoverItems[0]!,
    ...{ id: 'CO-99', state: 'Met', missing: '', decisions: ['D01'], requirements: [] },
    before: actions,
  };
  const signed = Object.fromEntries(
    actions.map((action) => [
      action,
      { ...approvals[action], signed: { on: '2027-02-01', kept: 'Invented folder' } },
    ]),
  ) as unknown as Record<Action, SignOff>;

  it('lets a step go on only when its items are met and its own permission is signed', () => {
    for (const action of actions) {
      expect(openFor(action, facts, [met], signed), action).toEqual([]);
      expect(openFor(action, facts, [met], { ...signed, [action]: approvals[action] })).toEqual([
        expect.stringMatching(/Nobody has signed the permission/),
      ]);
    }
    const loose = { ...signed, invite: { ...signed.invite, signed: { on: 'soon', kept: 'x' } } };
    expect(openFor('invite', facts, [met], loose)).toHaveLength(1);
    expect(openFor('invite', facts, [], signed)).toEqual(['No item was listed for this step']);
    const half: CutoverItem = { ...met, state: 'Partly met', missing: 'Something' };
    expect(openFor('invite', facts, [half], signed)).toEqual([
      expect.stringContaining('Something'),
    ]);
    // Marked as met, but a decision behind it is open.
    expect(
      openFor('invite', { ...facts, decisions: new Map() }, [met], signed).length,
    ).toBeGreaterThan(0);
  });

  it('claims nothing that the other records do not support, and permits nothing today', () => {
    expect(mistakes(cutoverItems, now)).toEqual([]);
    expect(new Set(cutoverItems.map((item) => item.id)).size).toBe(cutoverItems.length);
    for (const action of actions) {
      expect(openFor(action, now).length, action).toBeGreaterThan(1);
      expect(approvals[action].signed, action).toBeNull();
    }
    for (const item of cutoverItems)
      for (const id of item.decisions) expect(now.decisions.has(id), `${item.id} ${id}`).toBe(true);
  });

  it('names everything that has to be confirmed', () => {
    const areas = cutoverItems.map((item) => item.area).join(', ');
    for (const word of [
      ...['Domain and DNS', 'Branding', 'Service accounts', 'Payment provider', 'Zoom'],
      ...['Privacy notice', 'Verified balances', 'Acceptance tests', 'earlier route'],
    ])
      expect(areas).toContain(word);
  });

  // The acceptance run writes the paper and its evidence, then runs this again.
  it.skipIf(process.env.UAT_RUN)('is the paper in docs, with evidence that exists', async () => {
    const file = 'docs/cutover-readiness.md';
    const wanted = await format(writeCutover(now), {
      ...(await resolveConfig(file)),
      parser: 'markdown',
    });
    expect(read(file).replaceAll('\r\n', '\n')).toBe(wanted);
    for (const item of cutoverItems)
      for (const evidence of item.evidence) expect(existsSync(evidence), evidence).toBe(true);
  });

  it('is never carried out by a program', () => {
    const command = read('scripts/check-cutover.ts');
    expect(command).toContain('read only');
    for (const file of ['check-cutover', 'cutover-facts', 'cutover-rules'])
      expect(read(`scripts/${file}.ts`), file).not.toMatch(
        /\b(insert into|update \w+ set|delete from|drop |truncate|spawn|execFile)/i,
      );
    for (const name of readdirSync('.github/workflows'))
      expect(read(`.github/workflows/${name}`)).not.toMatch(/check:cutover|db:migrate.*production/);
  });
});
