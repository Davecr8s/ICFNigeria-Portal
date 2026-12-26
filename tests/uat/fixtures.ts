import { existsSync, readFileSync } from 'node:fs';

/** Where the invented records of the tests come from. IDs are permanent. */
export const fixtures: { id: string; what: string; source: string; sign: RegExp }[] = [
  {
    id: 'FX-01',
    what: 'One account for each role (`<role>@example.test`), Ada, Bayo, Chika and others called Example, and `SAMPLE-` records',
    source: 'scripts/sample-data.ts',
    sign: /SAMPLE|sample-data|'(member|applicant|president|secretary|board-member)@example\.test/,
  },
  {
    id: 'FX-02',
    what: 'A fresh account for each browser test (`e2e-<random>@example.test`), with a record `T-<letters>` for a member',
    source: 'tests/e2e/accounts.ts',
    sign: /from '\.\/accounts'/,
  },
  {
    id: 'FX-03',
    what: 'Accounts for each role in database tests, called after their role',
    source: 'tests/integration/people.ts',
    sign: /from '\.\/people'/,
  },
  {
    id: 'FX-04',
    what: 'Applicants with whole answers, and a document that passed its checks',
    source: 'tests/integration/applicants.ts',
    sign: /from '\.\/applicants'/,
  },
  {
    id: 'FX-05',
    what: 'Approved fees: 2,500.50 for a workshop and 1,234.50 for dues of tier T1. ICF Nigeria has decided no fee',
    source: 'tests/e2e/invoices.ts',
    sign: /approved(Fee|Dues)\(/,
  },
  {
    id: 'FX-06',
    what: 'Confirmed payments of the practice provider',
    source: 'tests/integration/payments.ts',
    sign: /from '\.\/payments'/,
  },
  {
    id: 'FX-07',
    what: 'A member list, old forms, earlier and later payments, and opening balances',
    source: 'tests/fixtures/migration',
    sign: /master-list|earlier-payments|fixtures\/migration/,
  },
  {
    id: 'FX-08',
    what: 'A January register in three sheets: renewals, payments and money without an owner',
    source: 'tests/fixtures/migration',
    sign: /register-(renewals|payments|unmatched)|fixtures\/migration/,
  },
  {
    id: 'FX-09',
    what: 'Small PDF files and pictures, a program with a false name, and the harmless test virus',
    source: 'tests/sample-files.ts',
    sign: /sample-files'/,
  },
  {
    id: 'FX-10',
    what: 'An approved evening on 14 March 2026 with Host Example',
    source: 'tests/approved-event.ts',
    sign: /approved-event'/,
  },
  {
    id: 'FX-11',
    what: 'The same evening with places and attendance that are present, late, absent and unknown',
    source: 'tests/attended-event.ts',
    sign: /attended-event'/,
  },
  {
    id: 'FX-12',
    what: 'An approved attendance rule and an approved certificate design. ICF Nigeria has decided neither',
    source: 'tests/approved-rule.ts',
    sign: /approved-(rule|design)'/,
  },
  {
    id: 'FX-13',
    what: 'One thousand members called Person, 300 renewals of 100.50 and 200 private files',
    source: 'scripts/rehearse-recovery.ts',
    sign: /const membersWanted/,
  },
  {
    id: 'FX-14',
    what: 'Sixty members, 120 private files, faults and an address for alerts, made for the practice of backups',
    source: 'scripts/rehearse-operations.ts',
    sign: /const alertMails/,
  },
  {
    id: 'FX-15',
    what: 'A final Master List and a Global report, with a new, a changed, a missing and two people of one email',
    source: 'tests/fixtures/cutover',
    sign: /folder: 'cutover'/,
  },
];

/** The invented records that one test file uses, read from the file itself. */
export function fixturesOf(file: string): string[] {
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');
  return fixtures.filter((one) => one.sign.test(text)).map((one) => one.id);
}
