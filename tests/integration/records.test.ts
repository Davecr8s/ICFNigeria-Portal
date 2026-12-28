import { randomUUID } from 'node:crypto';
import { eq, getTableName, sql } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDatabase, type Transaction } from '@/platform/database/client';
import * as schema from '@/platform/database/schema';
import {
  assertSampleDataAllowed,
  createSampleAccounts,
  createSampleRecords,
} from '../../scripts/sample-data';

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });

beforeAll(async () => {
  await owner.connect();
  await createSampleAccounts(db, 'not-a-usable-hash');
  await createSampleRecords(db);
});
afterAll(async () => {
  await owner.end();
  await db.$client.end();
});

const undo = new Error('undo');

function message(error: unknown): string {
  const { cause, message: text } = error as Error;
  return cause instanceof Error ? cause.message : text;
}

/** Runs the statements as the app, checks deferred rules, and always undoes them. */
async function attempt(...statements: string[]): Promise<string> {
  try {
    await db.transaction(async (tx) => {
      for (const statement of statements)
        if (!(await tx.execute(sql.raw(statement))).rowCount)
          throw new Error(`Changed nothing: ${statement}`);
      await tx.execute(sql`set constraints all immediate`);
      throw undo;
    });
  } catch (error) {
    if (error === undo) return 'accepted';
    return message(error);
  }
  throw new Error('unreachable');
}

const person = (role: string) => `(select id from "user" where email = '${role}@example.test')`;
const invoice = (name: string) => `(select id from invoice where reference = 'SAMPLE-INV-${name}')`;
const payment = (name: string) => `(select id from payment where reference = 'SAMPLE-PAY-${name}')`;
const entry = (name: string) =>
  `(select id from bank_entry where external_key = 'SAMPLE-BANK-${name}')`;
const member = (name: string) => `(select id from member where full_name = '${name} Example')`;
const application = (last: string) =>
  `(select id from application where reference like 'SAMPLE-%' and status = '${last}')`;
const event = (title: string) => `(select id from event where title = 'SAMPLE ${title}')`;
const request = (id: string, kind: string, by = 'education-team', approvals = 1) =>
  `insert into approval_request (id, kind, required_approvals, requested_by, reason)
   values ('${id}', '${kind}', ${approvals}, ${person(by)}, 'test')`;
const decide = (id: string, by: string, decision = 'approved', role = by) =>
  `insert into approval_decision (request_id, decided_by, acting_role, decision, reason)
   values ('${id}', ${person(by)}, '${role.replaceAll('-', '_')}', '${decision}', 'test')`;
const allocate = (from: string, to: string, amount: number, currency = 'NGN') =>
  `insert into allocation (payment_id, invoice_id, amount_minor, currency)
   values (${payment(from)}, ${invoice(to)}, ${amount}, '${currency}')`;
const bankPayment = (name: string, amount: number, match = 'null', reference = name) =>
  `insert into payment (reference, channel, provider, external_reference, bank_entry_id, match_id,
     amount_minor, currency, paid_at, verified_at)
   values ('T-${reference}', 'bank_transfer', 'sample_bank', 'SAMPLE-BANK-${name}', ${entry(name)}, ${match},
     ${amount}, 'NGN', now(), now())`;
const id = randomUUID();
const other = randomUUID();
const third = randomUUID();

/** Each row: what is tried, what the database must answer, and the statements. */
function cases(rows: [string, string, ...string[]][]) {
  it.each(rows)('%s: %s', async (_name, expected, ...statements) => {
    expect(await attempt(...statements)).toContain(expected);
  });
}

describe('sample data', () => {
  it('is refused outside development and test', () => {
    expect(() => assertSampleDataAllowed('staging')).toThrow('Refusing');
    expect(() => assertSampleDataAllowed('production')).toThrow('Refusing');
    expect(() => assertSampleDataAllowed('test')).not.toThrow();
  });

  it('covers every table and role, and is created once', async () => {
    expect(await createSampleRecords(db)).toBe(false);
    const empty: string[] = [];
    // Written by the sign-in library when people use the portal.
    const skipped = ['session', 'verification', 'two_factor', 'rate_limit'];
    // Exists only after a handover took place, which needs people with two-step verification: see handovers.test.ts.
    skipped.push('handover_case');
    for (const table of Object.values(schema)) {
      if (!(table instanceof PgTable) || skipped.includes(getTableName(table))) continue;
      if (
        (
          await db
            .select({ one: sql`1` })
            .from(table)
            .limit(1)
        ).length === 0
      )
        empty.push(getTableName(table));
    }
    expect(empty).toEqual([]);
    const held = await db
      .selectDistinct({ role: schema.roleAssignment.role })
      .from(schema.roleAssignment);
    expect(held.length).toBe(13);
  });

  it('gives each invoice its calculated billing status', async () => {
    const rows = await db
      .select({ reference: schema.invoice.reference, status: schema.invoiceBalance.billingStatus })
      .from(schema.invoiceBalance)
      .innerJoin(schema.invoice, eq(schema.invoice.id, schema.invoiceBalance.invoiceId));
    const found = Object.fromEntries(rows.map((row) => [row.reference.slice(11), row.status]));
    expect(found).toMatchObject({
      PAID: 'paid',
      PART: 'part_paid',
      OVERPAID: 'overpaid',
      REFUNDED: 'due',
      EXEMPT: 'exempt',
      SPONSORED: 'paid',
      DUE: 'due',
    });
    expect(found).not.toHaveProperty('VOID');
    expect(found).not.toHaveProperty('DRAFT');
  });
});

describe('structure', () => {
  const tables = Object.values(schema).filter((table) => table instanceof PgTable);

  it('has no place for card details', () => {
    const names = tables.flatMap((t) => getTableConfig(t).columns.map((c) => c.name));
    expect(names.filter((name) => /card|cvv|cvc|expiry|\bpan\b/.test(name))).toEqual([]);
  });

  it('stores money in whole minor units beside a currency, and times with a time zone', async () => {
    const { rows } = await owner.query<{
      table_name: string;
      column_name: string;
      data_type: string;
    }>(
      `select table_name, column_name, data_type from information_schema.columns where table_schema = 'public'`,
    );
    const money = rows.filter((row) => row.column_name.endsWith('_minor'));
    expect(money.length).toBeGreaterThan(15);
    expect(money.filter((row) => row.data_type !== 'bigint')).toEqual([]);
    // Their currency is on the parent record.
    const inherits = ['fee_rule', 'invoice_line', 'instalment'];
    const withCurrency = rows.filter((r) => r.column_name === 'currency').map((r) => r.table_name);
    expect(money.filter((r) => ![...inherits, ...withCurrency].includes(r.table_name))).toEqual([]);
    expect(rows.filter((row) => row.data_type === 'timestamp without time zone')).toEqual([]);
  });

  it('lets the app delete only sign-in records, and never change history', async () => {
    const { rows } = await db.execute<{ name: string; deletes: boolean; updates: boolean }>(sql`
      select tablename as name, has_table_privilege(quote_ident(tablename), 'delete') as deletes,
        has_table_privilege(quote_ident(tablename), 'update') as updates
      from pg_tables where schemaname = 'public'`);
    expect(
      rows
        .filter((row) => row.deletes)
        .map((row) => row.name)
        .sort(),
    ).toEqual(['account', 'rate_limit', 'session', 'two_factor', 'user', 'verification']);
    const fixed = rows.filter((row) => !row.updates).map((row) => row.name);
    expect(fixed).toEqual(
      expect.arrayContaining([
        'audit_event',
        'payment',
        'allocation',
        'bank_entry',
        'approval_decision',
        'environment_mark',
      ]),
    );
    expect(fixed.length).toBe(58);
  });

  it('protects history from the owner role too', async () => {
    // The sample handover still waits, so the case is put there past its rule. The rule under test is on again below.
    await owner.query('alter table handover_case disable trigger user');
    await owner.query(
      `insert into handover_case (handover_id, kind, record_id, outcome)
       select id, 'decision', 'T-' || id, 'moved' from role_handover limit 1 on conflict do nothing`,
    );
    await owner.query('alter table handover_case enable trigger user');
    for (const statement of [
      'update payment set amount_minor = 1',
      'delete from allocation',
      'delete from invoice',
      'delete from certificate',
      'delete from role_assignment',
      `update role_assignment set role = 'president'`,
      'delete from access_request',
      'delete from delegation',
      `update role_handover set evidence = 'other'`,
      'delete from handover_case',
      'delete from member_notice',
      `update member_notice set created_at = now() where status = 'sent'`,
      `update member_resource set title = 'other'`,
      'update support_access set minutes = 120',
      'truncate chapter_status_change',
      'truncate receipt cascade',
      'delete from stored_file',
      `update stored_file set sha256 = repeat('0', 64)`,
      `update notification set kind = 'other'`,
      'update optional_message_choice set agreed = true',
      `update application_declaration set wording = 'other'`,
      'delete from application_match',
      `update application_version set answers = '{}'`,
      'delete from application_assignment',
      `update application set reference = 'other'`,
    ])
      expect(message(await owner.query(statement).catch((error: unknown) => error))).toMatch(
        /append-only|cannot be changed/,
      );
  });
});

describe('people', () => {
  const change = (name: string, from: string | null, to: string, by = 'membership-director') =>
    `insert into chapter_status_change (member_id, from_status, to_status, reason, actor_id)
     values (${member(name)}, ${from ? `'${from}'` : 'null'}, '${to}', 'test', ${person(by)})`;
  const verify = (name: string, globalId: string, by = 'membership-director') =>
    `insert into verified_global_id (member_id, global_id, evidence, verified_by)
     values (${member(name)}, '${globalId}', 'test', ${person(by)})`;
  cases([
    [
      'a repeated Chapter ID',
      'member_chapter_id_unique',
      `insert into member (chapter_id, full_name) values ('SAMPLE-0001', 'X')`,
    ],
    [
      'a changed Chapter ID',
      'cannot be changed',
      `update member set chapter_id = 'NEW' where id = ${member('Ada')}`,
    ],
    [
      'a new member who starts active',
      'starts as pending',
      `insert into member (chapter_id, full_name, chapter_status) values ('N', 'X', 'active')`,
    ],
    [
      'a status typed in directly',
      'only through',
      `update member set chapter_status = 'lapsed' where id = ${member('Ada')}`,
    ],
    // Ada has a term today. The renewal tests show the lapse that is allowed.
    ['lapsing a member who is not overdue', 'unpaid after', change('Ada', 'active', 'lapsed')],
    ['a step from the wrong status', 'not the current status', change('Ada', 'lapsed', 'active')],
    ['a second first entry', 'not the current status', change('Ada', null, 'active')],
    ['reopening a closed member', 'change_allowed', change('Funmi', 'closed', 'active')],
    [
      'activation without a Chapter ID',
      'active_has_chapter_id',
      change('Dayo', 'pending', 'active'),
    ],
    [
      'activating yourself',
      'their own membership',
      `update member set chapter_id = 'N' where id = ${member('Dayo')}`,
      change('Dayo', 'pending', 'active', 'applicant'),
    ],
    [
      'a verified Global ID held twice',
      'verified_global_id_one_member',
      verify('Bayo', 'SAMPLE-G1'),
    ],
    ['a Global ID in another form', 'normal_form', verify('Bayo', 'sample-g1 ')],
    ['a second Global ID for one person', 'one_per_member', verify('Ada', 'SAMPLE-G2')],
    ['verifying yourself', 'their own record', verify('Dayo', 'SAMPLE-G4', 'applicant')],
    [
      'a claim that repeats a verified ID',
      'accepted',
      `insert into affiliation_claim (member_id, global_id) values (${member('Bayo')}, 'SAMPLE-G1')`,
    ],
    [
      'overlapping terms',
      'no_overlap',
      `insert into membership_term (member_id, tier_code, starts_on, ends_on) values (${member('Ada')}, 'T', '2025-12-31', '2026-12-30')`,
    ],
    [
      'the next term',
      'accepted',
      `insert into membership_term (member_id, tier_code, starts_on, ends_on) values (${member('Bayo')}, 'T', '2026-01-01', '2026-12-31')`,
    ],
  ]);
});

describe('applications', () => {
  const change = (from: string, to: string, by: string, reason = `'test'`) =>
    `insert into application_change (application_id, from_status, to_status, actor_id, reason)
     values (${application(from)}, '${from}', '${to}', ${by}, ${reason})`;
  const applicant = person('applicant');
  const director = person('membership-director');
  cases([
    [
      'a second open application',
      'application_one_open',
      `insert into application (reference, applicant_user_id) values ('T', ${applicant})`,
    ],
    [
      'approval by the applicant',
      'their own application',
      change('submitted', 'approved', applicant),
    ],
    ['approval by someone else', 'accepted', change('submitted', 'approved', director)],
    [
      'a decision without a reason',
      'change_reason',
      change('submitted', 'declined', director, 'null'),
    ],
    ['approval of a draft', 'change_allowed', change('draft', 'approved', director)],
    [
      'reopening a declined application',
      'change_allowed',
      change('declined', 'submitted', director),
    ],
    [
      'a status typed in directly',
      'only through',
      `update application set status = 'approved' where status = 'submitted'`,
    ],
    [
      'answers changed after submission',
      'after submission',
      `update application set answers = '{}' where status = 'submitted'`,
    ],
    [
      'answers changed in a draft',
      'accepted',
      `update application set answers = '{}' where status = 'draft'`,
    ],
    [
      'agreeing after submission',
      'when the application is first sent',
      `insert into application_declaration (application_id, statement, wording) values (${application('declined')}, 'accurate', 'x')`,
    ],
    [
      'a version recorded after sending',
      'only while the applicant is sending',
      `insert into application_version (application_id, version, answers, file_ids, accurate_wording) values (${application('submitted')}, 2, '{}', '[]', 'x')`,
    ],
    [
      'looking after your own application',
      'their own application',
      `insert into application_assignment (application_id, assigned_to, assigned_by) values (${application('submitted')}, ${applicant}, ${director})`,
    ],
    [
      'a match with itself',
      'application_match_not_itself',
      `insert into application_match (application_id, other_application_id, reasons) values (${application('declined')}, ${application('declined')}, '[]')`,
    ],
    [
      'reviewing your own evidence',
      'their own evidence',
      `insert into evidence_review (evidence_id, outcome, reason, reviewed_by) select id, 'accepted', 'x', submitted_by from application_evidence limit 1`,
    ],
  ]);
});

describe('approvals', () => {
  const ask = request(id, 'payment_match', 'membership-support', 2);
  cases([
    [
      'two different people',
      'accepted',
      ask,
      decide(id, 'finance-director'),
      decide(id, 'president'),
    ],
    ['deciding your own request', 'their own request', ask, decide(id, 'membership-support')],
    ['one person twice', 'one_per_person', ask, decide(id, 'president'), decide(id, 'president')],
    [
      'a role the person does not hold',
      'does not hold the role',
      ask,
      decide(id, 'member', 'approved', 'president'),
    ],
    [
      'a third decision',
      'already closed',
      ask,
      decide(id, 'finance-director'),
      decide(id, 'president'),
      decide(id, 'secretary'),
    ],
    [
      'approval after a return',
      'already closed',
      ask,
      decide(id, 'finance-director', 'returned'),
      decide(id, 'president'),
    ],
    [
      'approval after withdrawal',
      'already closed',
      ask,
      `update approval_request set withdrawn_at = now() where id = '${id}'`,
      decide(id, 'president'),
    ],
    [
      'withdrawal after approval',
      'cannot be withdrawn',
      ask,
      decide(id, 'finance-director'),
      decide(id, 'president'),
      `update approval_request set withdrawn_at = now() where id = '${id}'`,
    ],
    ['a match that needs one approval', 'match_needs_two', request(id, 'payment_match')],
  ]);
});

describe('access requests', () => {
  const ask = (by: string) => request(id, 'access_change', by);
  const grant = (email: string, more = '') =>
    `insert into access_request (id, action, approval_request_id, requested_as, target_name, target_email, role${more && ', applied_at'})
     values ('${other}', 'grant_role', '${id}', 'secretary', 'X', '${email}', 'it_admin'${more})`;
  const apply = `update access_request set applied_at = now() where id = '${other}'`;
  cases([
    [
      'two officers',
      'accepted',
      ask('secretary'),
      grant('x@example.test'),
      decide(id, 'president'),
      apply,
    ],
    ['no approval', 'approval is not complete', ask('secretary'), grant('x@example.test'), apply],
    [
      'applied from the start',
      'only after approval',
      ask('secretary'),
      grant('x@example.test', ', now()'),
    ],
    ['asking for yourself', 'their own access', ask('secretary'), grant('secretary@example.test')],
    [
      'approving your own access',
      'their own access',
      ask('secretary'),
      grant('president@example.test'),
      decide(id, 'president'),
    ],
    [
      'approving your own request',
      'their own request',
      ask('secretary'),
      grant('x@example.test'),
      decide(id, 'secretary'),
    ],
    [
      'a changed request',
      'cannot be changed',
      ask('secretary'),
      grant('x@example.test'),
      `update access_request set role = 'finance_director' where id = '${other}'`,
    ],
    [
      'delegating to yourself',
      'delegation_two_people',
      `insert into delegation (from_user_id, to_user_id, permission, starts_at, ends_at, reason, approved_by) values (${person('president')}, ${person('president')}, 'x', now(), now() + interval '1 day', 'x', ${person('secretary')})`,
    ],
  ]);
});

describe('fees and invoices', () => {
  const schedule = `(select id from fee_schedule where version = 2 and name like '%fees, not real')`;
  const addFee = `insert into fee_rule (schedule_id, code, purpose, description, amount_minor, tier_code, tier_name, global_statuses) values (${schedule}, 'T', 'renewal', 'test', 5, 'T', 'Test tier', '{valid}')`;
  const attach = `update fee_schedule set approval_request_id = '${id}' where version = 2 and name like '%fees, not real'`;
  const approveSchedule = `update fee_schedule set status = 'approved', approved_at = now() where version = 2 and name like '%fees, not real'`;
  const ask = request(id, 'fee_schedule', 'finance-director');
  const issue = (name: string) =>
    `update invoice set status = 'issued', issued_at = now(), issued_by = ${person('finance-director')} where id = ${invoice(name)}`;
  const makeVoid = (name: string) =>
    `update invoice set status = 'void', voided_at = now(), voided_by = ${person('finance-director')}, void_reason = 'test' where id = ${invoice(name)}`;
  cases([
    ['approved fees', 'accepted', addFee, ask, attach, decide(id, 'president'), approveSchedule],
    ['fees without approval', 'approval is not complete', addFee, approveSchedule],
    [
      'fees still waiting for approval',
      'approval is not complete',
      addFee,
      ask,
      attach,
      approveSchedule,
    ],
    ['a fee added while approval waits', 'sent for approval', ask, attach, addFee],
    [
      'an old approval on new fees',
      'undecided approval request',
      ask,
      decide(id, 'president'),
      addFee,
      attach,
    ],
    ['a changed approved fee', 'sent for approval', `update fee_rule set amount_minor = 1`],
    [
      'a repeated invoice reference',
      'invoice_reference_unique',
      `insert into invoice (reference, member_id, currency, total_minor) values ('SAMPLE-INV-DUE', ${member('Ada')}, 'NGN', 1)`,
    ],
    ['issuing a correct draft', 'accepted', issue('DRAFT')],
    [
      'a total that differs from the lines',
      'must equal its lines',
      `update invoice set total_minor = 5 where id = ${invoice('DRAFT')}`,
      issue('DRAFT'),
    ],
    [
      'a fee nobody approved',
      'approved fee schedule',
      `update invoice_line set unit_minor = 5, amount_minor = 5 where invoice_id = ${invoice('DRAFT')}`,
      `update invoice set total_minor = 5 where id = ${invoice('DRAFT')}`,
      issue('DRAFT'),
    ],
    [
      'a changed issued invoice',
      'issued invoice cannot be changed',
      `update invoice set total_minor = 5 where id = ${invoice('DUE')}`,
    ],
    [
      'a changed issued line',
      'issued invoice cannot be changed',
      `update invoice_line set description = 'x' where invoice_id = ${invoice('DUE')}`,
    ],
    ['voiding an unpaid invoice', 'accepted', makeVoid('DUE')],
    ['voiding a paid invoice', 'money applied', makeVoid('PAID')],
    [
      'bringing back a void invoice',
      'issued invoice cannot be changed',
      `update invoice set status = 'issued', voided_at = null, void_reason = null where id = ${invoice('VOID')}`,
    ],
    [
      'a line that does not multiply',
      'invoice_line_amount',
      `update invoice_line set quantity = 2 where invoice_id = ${invoice('DRAFT')}`,
    ],
    [
      'a currency that is not a code',
      'invoice_currency',
      `insert into invoice (reference, member_id, currency, total_minor) values ('T', ${member('Ada')}, 'naira', 1)`,
    ],
  ]);
});

describe('payments', () => {
  const waiting = `(select id from payment_match where bank_entry_id = ${entry('WAITING')})`;
  const waitingRequest = `(select approval_request_id from payment_match where bank_entry_id = ${entry('WAITING')})`;
  const secondApproval = decide(id, 'president').replace(`'${id}'`, waitingRequest);
  const pay = bankPayment('WAITING', 1_000_000, waiting);
  const allocateWaiting = (amount: number) =>
    allocate('PAID', 'PART', amount).replace('SAMPLE-PAY-PAID', 'T-WAITING');
  const gateway = (reference: string, amount: number) =>
    `insert into payment (reference, channel, provider, external_reference, attempt_id, amount_minor, currency, paid_at, verified_at)
     select 'T', 'gateway', provider, provider_reference, id, ${amount}, currency, now(), now()
     from payment_attempt where provider_reference = 'SAMPLE-GW-${reference}'`;
  const start = (reference: string, currency: string) =>
    `insert into payment_attempt (invoice_id, provider, provider_reference, amount_minor, currency, started_by,
       payer_name, beneficiary_name, purpose, expires_at)
     values (${invoice('DUE')}, 'sample_gateway', '${reference}', 1000000, '${currency}', ${person('member')},
       'T', 'T', 'T', now())`;
  const confirm = (reference: string) =>
    `update payment_attempt set status = 'verified', settled_at = now(), reported_minor = amount_minor,
       reported_currency = currency where provider_reference = '${reference}'`;
  cases([
    [
      'a clear bank transfer',
      'accepted',
      bankPayment('UNMATCHED', 900_000),
      allocate('CLEAR', 'DUE', 1).replace('SAMPLE-PAY-CLEAR', 'T-UNMATCHED'),
    ],
    ['a bank entry used twice', 'payment_', bankPayment('CLEAR', 400_000)],
    ['an amount the bank did not report', 'does not agree', bankPayment('UNMATCHED', 900_001)],
    ['a provider payout counted as a payment', 'does not agree', bankPayment('PAYOUT', 1_980_000)],
    ['an unclear transfer with one approval', 'approval is not complete', pay],
    ['going around the match', 'needs an approved match', bankPayment('WAITING', 1_000_000)],
    [
      'an unclear transfer with both approvals',
      'accepted',
      secondApproval,
      pay,
      allocateWaiting(500_000),
    ],
    [
      'more than the approved match',
      'beyond the approved match',
      secondApproval,
      pay,
      allocateWaiting(500_001),
    ],
    [
      'a match changed after a decision',
      'undecided approval request',
      `insert into payment_match_line (match_id, invoice_id, amount_minor, currency) values (${waiting}, ${invoice('DUE')}, 1, 'NGN')`,
    ],
    ['a failed online payment', 'verified attempt', gateway('FAILED', 1_000_000)],
    ['the same provider reference twice', 'payment_', gateway('PAID', 1_000_000)],
    [
      'a correct online payment',
      'accepted',
      start('SAMPLE-GW-T', 'NGN'),
      confirm('SAMPLE-GW-T'),
      gateway('T', 1_000_000),
    ],
    [
      'an online payment that nobody confirmed',
      'verified attempt',
      start('SAMPLE-GW-T', 'NGN'),
      gateway('T', 1_000_000),
    ],
    [
      'a different online amount',
      'verified attempt',
      start('SAMPLE-GW-T', 'NGN'),
      confirm('SAMPLE-GW-T'),
      gateway('T', 999_999),
    ],
    ['a different currency', 'payment_attempt_invoice_fk', start('SAMPLE-GW-T', 'USD')],
    [
      'a repeated provider notice',
      'provider_event_key',
      `insert into provider_event (provider, event_key, kind) values ('sample_gateway', 'SAMPLE-EVENT-1', 'payment')`,
    ],
    [
      'the same bank line in another statement',
      'external_key',
      `insert into bank_entry (statement_id, line_number, external_key, booked_on, amount_minor, currency, narration) select statement_id, 99, external_key, booked_on, amount_minor, currency, narration from bank_entry limit 1`,
    ],
    [
      'the same statement file twice',
      'file_sha256',
      `insert into bank_statement (file_sha256, account_label, currency, starts_on, ends_on, opening_minor, closing_minor, imported_by) select file_sha256, account_label, currency, starts_on, ends_on, opening_minor, closing_minor, imported_by from bank_statement limit 1`,
    ],
    ['more than was paid', 'more than the payment', allocate('CLEAR', 'DUE', 1)],
    [
      'an allocation in another currency',
      'allocation_payment_fk',
      allocate('REFUNDED', 'REFUNDED', 1, 'USD'),
    ],
    ['money on a void invoice', 'issued invoice', allocate('CLEAR', 'VOID', 1)],
    ['money on another person’s invoice', 'started for', allocate('PAID', 'DUE', 1)],
    ['a refunded payment used again', 'more than the payment', allocate('REFUNDED', 'REFUNDED', 1)],
    [
      'a second receipt',
      'receipt_allocation_id_unique',
      `insert into receipt (reference, allocation_id) select 'T', allocation_id from receipt limit 1`,
    ],
    [
      'a receipt for a reversal',
      'needs money applied',
      `insert into receipt (reference, allocation_id) select 'T', id from allocation where amount_minor < 0`,
    ],
  ]);

  const refund = (amount: number) =>
    `insert into adjustment (id, reference, kind, payment_id, amount_minor, currency, reason, evidence, approval_request_id)
     values ('${other}', 'T', 'refund', ${payment('PAID')}, ${amount}, 'NGN', 'test', 'test', '${id}')`;
  const ask = request(id, 'adjustment', 'finance-director');
  const approved = decide(id, 'president');
  const post = `update adjustment set posted_at = now(), external_reference = 'T', executed_on = current_date,
    executed_note = 'test' where id = '${other}'`;
  const reverse = (amount = 'amount_minor') =>
    `insert into allocation (payment_id, invoice_id, amount_minor, currency, reversal_of_id, adjustment_id)
     select payment_id, invoice_id, -${amount}, currency, id, '${other}' from allocation where payment_id = ${payment('PAID')}`;
  cases([
    ['an approved refund', 'accepted', ask, refund(1_000_000), approved, post, reverse()],
    ['a refund without approval', 'approval is not complete', ask, refund(1), post],
    [
      'a refund that leaves the invoice paid',
      'more than the payment',
      ask,
      refund(1),
      approved,
      post,
    ],
    [
      'a refund larger than the payment',
      'more than the payment',
      ask,
      refund(1_000_001),
      approved,
      post,
      reverse(),
    ],
    [
      'a reversal before the refund is posted',
      'posted adjustment',
      ask,
      refund(1_000_000),
      reverse(),
    ],
    [
      'a partial reversal',
      'one whole allocation',
      ask,
      refund(1_000_000),
      approved,
      post,
      reverse('1'),
    ],
    [
      'a repeated settlement',
      'settlement_reference',
      `insert into settlement (provider, provider_reference, currency, gross_minor, deduction_minor, net_minor, settled_on) values ('sample_gateway', 'SAMPLE-SETTLED', 'NGN', 1, 0, 1, now())`,
    ],
    [
      'a settlement that does not add up',
      'settlement_net',
      `insert into settlement (provider, provider_reference, currency, gross_minor, deduction_minor, net_minor, settled_on) values ('g', 'T', 'NGN', 10, 1, 10, now())`,
    ],
    [
      'reconciling against the wrong bank entry',
      'does not agree',
      `update settlement set bank_entry_id = ${entry('UNMATCHED')}, reconciled_at = now(), reconciled_by = ${person('finance-director')} where provider_reference = 'SAMPLE-NOT-IN-BANK'`,
    ],
  ]);

  it('posts one payment when the same notice arrives many times at once', async () => {
    const reference = `T-${randomUUID()}`;
    await db.execute(sql.raw(start(reference, 'NGN')));
    await db.execute(sql.raw(confirm(reference)));
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, (_, index) =>
        db.execute(
          sql.raw(`insert into payment (reference, channel, provider, external_reference, attempt_id, amount_minor, currency, paid_at, verified_at)
            select '${reference}-${index}', 'gateway', provider, provider_reference, id, amount_minor, currency, now(), now()
            from payment_attempt where provider_reference = '${reference}'`),
        ),
      ),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  });

  it('never allocates more than the payment when requests overlap', async () => {
    await db.execute(sql.raw(bankPayment('UNMATCHED', 900_000)));
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        db.execute(
          sql.raw(allocate('CLEAR', 'DUE', 400_000).replace('SAMPLE-PAY-CLEAR', 'T-UNMATCHED')),
        ),
      ),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(2);
    for (const result of results)
      if (result.status === 'rejected')
        expect(message(result.reason)).toContain('more than the payment');
  });
});

describe('events and certificates', () => {
  const register = (title: string, email: string, by = 'null') =>
    `insert into registration (event_id, member_id, full_name, email) values (${event(title)}, ${by}, 'X', '${email}')`;
  const attach = `update event set approval_request_id = '${id}' where id = ${event('draft event')}`;
  const publish = `update event set status = 'published', published_at = now() where id = ${event('draft event')}`;
  const visible = `update event set visibility = 'public' where id = ${event('draft event')}`;
  const ask = request(id, 'event_publication');
  const approved = decide(id, 'education-director');
  const registration = (name: string) =>
    `(select id from registration where event_id = ${event('finished event')} and full_name = '${name} Example')`;
  const judge = (name: string, minutes: number, minimum: number, outcome: string) =>
    `insert into eligibility_decision (registration_id, minutes_attended, minimum_minutes, outcome, decided_by)
     values (${registration(name)}, ${minutes}, ${minimum}, '${outcome}', ${person('education-team')})`;
  const waiting = `event_id = ${event('open event')} and status = 'waiting'`;
  const approveChange = `insert into approval_decision (request_id, decided_by, acting_role, decision, reason)
    select approval_request_id, ${person('membership-director')}, 'membership_director', 'approved', 'test' from event_change where ${waiting}`;
  const takeOver = `update event e set starts_at = c.starts_at, ends_at = c.ends_at from event_change c where c.event_id = e.id and c.status = 'waiting' and e.id = ${event('open event')}`;
  const settleChange = `update event_change set status = 'applied', settled_at = now() where ${waiting}`;
  const design = `(select id from certificate_template where name like 'SAMPLE%')`;
  const listFor = (title: string, rule = 'e.attendance_rule_id', template = design) =>
    `insert into certificate_batch (id, event_id, import_id, rule_id, template_id, approval_request_id)
     select '${other}', e.id, i.id, ${rule}, ${template}, '${id}' from event e join attendance_import i on i.event_id = e.id where e.id = ${event(title)}`;
  const batch = listFor('finished event');
  // A second event with attendance, where no list was sent yet: three rows, and Visitor has a place.
  const attended = `with report as (
      insert into attendance_import (event_id, source, content_sha256) values (${event('open event')}, 'csv', repeat('c', 64)) returning id, event_id)
    insert into attendance_entry (import_id, event_id, row_number, joined_at, left_at)
      select id, event_id, n, now() - interval '1 hour', now() from report, generate_series(1, 3) n`;
  const visitor = `(select id from registration where event_id = ${event('open event')})`;
  const answer = (outcome: string, place = 'null', where = 'true') =>
    `insert into attendance_review (entry_id, event_id, outcome, registration_id, basis, reason, decided_by)
     select id, event_id, '${outcome}', ${place}, 'person', 'x', ${person('education-team')} from attendance_entry where event_id = ${event('open event')} and ${where}`;
  const except = `insert into eligibility_exception (registration_id, event_id, import_id, reason, asked_by)
     select ${visitor}, event_id, id, 'x', ${person('education-team')} from attendance_import where event_id = ${event('open event')}`;
  const newRule = `insert into attendance_rule (id, name, minimum_minutes, approval_request_id, created_by) values ('${other}', 'T', 30, '${id}', ${person('education-team')})`;
  const giveRule = `update event set attendance_rule_id = '${other}', attendance_minimum_minutes = 30 where id = ${event('open event')}`;
  const list = (name: string) =>
    `insert into certificate_batch_item (batch_id, registration_id, decision_id) select '${other}', registration_id, id from eligibility_decision where registration_id = ${registration(name)}`;
  /** Says what was approved, unless a column is given another value. */
  const certify = (number: string, more: Record<string, string> = {}) => {
    const values = {
      number: `'${number}'`,
      registration_id: 'r.id',
      batch_item_id: 'i.id',
      recipient_name: 'r.full_name',
      template_id: 'b.template_id',
      event_title: 'e.title',
      starts_at: 'e.starts_at',
      ends_at: 'e.ends_at',
      ...more,
    };
    return `insert into certificate (${Object.keys(values).join(', ')}) select ${Object.values(values).join(', ')}
      from certificate_batch_item i join certificate_batch b on b.id = i.batch_id join event e on e.id = b.event_id
      join registration r on r.id = i.registration_id where b.id = '${other}'`;
  };
  const ofAda = `(select id from certificate where registration_id = ${registration('Ada')} and revoked_at is null)`;
  const askEnd = `insert into certificate_change (certificate_id, kind, approval_request_id, created_by) values (${ofAda}, 'withdraw', '${third}', ${person('education-team')})`;
  const askName = `insert into certificate_change (certificate_id, kind, recipient_name, template_id, approval_request_id, created_by) values (${ofAda}, 'correct', 'Ada T. Example', ${design}, '${third}', ${person('education-team')})`;
  const end = `update certificate set revoked_at = now(), revoked_by = ${person('membership-director')}, revoke_reason = 'x' where id = ${ofAda}`;
  const change = request(third, 'certificate_change');
  const agreed = decide(third, 'membership-director');
  const revoke = [change, askEnd, agreed, end];
  /** The new certificate for the one that Ada just lost. */
  const replace = (name: string, revoked = 'is not null') =>
    `insert into certificate (number, registration_id, batch_item_id, recipient_name, template_id, event_title, starts_at, ends_at, replaces_certificate_id)
     select 'T', registration_id, batch_item_id, '${name}', template_id, event_title, starts_at, ends_at, id from certificate where registration_id = ${registration('Ada')} and revoked_at ${revoked}`;
  const release = request(id, 'certificate_release');
  cases([
    ['publication with approval', 'accepted', visible, ask, attach, approved, publish],
    ['publication without approval', 'approval is not complete', visible, ask, attach, publish],
    [
      'publication while the audience is undecided',
      'event_published',
      ask,
      attach,
      approved,
      publish,
    ],
    ['details changed while approval waits', 'approved event details', ask, attach, visible],
    [
      'an attendance rule changed after approval',
      'approved event details',
      `update event set attendance_minimum_minutes = 1 where id = ${event('finished event')}`,
    ],
    [
      'an event approved by the person who drafted it',
      'approve an event they drafted',
      visible,
      request(id, 'event_publication', 'education-director'),
      attach,
      decide(id, 'education-team'),
      publish,
    ],
    [
      'an event without a number of places',
      'number of places',
      visible,
      `update event set capacity = null where id = ${event('draft event')}`,
      ask,
      attach,
      approved,
      publish,
    ],
    [
      'guests at an event for members',
      'event_guests',
      `update event set visibility = 'members', guests_allowed = true where id = ${event('draft event')}`,
    ],
    ['a new time without approval', 'approval is not complete', takeOver],
    [
      'a new time that nobody approved',
      'approved change',
      `${takeOver.replace('starts_at = c.starts_at', "starts_at = c.starts_at - interval '1 hour'")}`,
    ],
    ['an approved new time', 'accepted', approveChange, takeOver, settleChange],
    [
      'an approved change left out of the event',
      'does not hold this change',
      approveChange,
      settleChange,
    ],
    [
      'two changes at once',
      'event_change_one_waiting',
      request(id, 'event_change'),
      `insert into event_change (event_id, starts_at, ends_at, description, host_name, capacity, approval_request_id)
       select id, starts_at, ends_at, description, host_name, capacity, '${id}' from event where id = ${event('open event')}`,
    ],
    [
      'a change to a draft',
      'only a published event',
      request(id, 'event_change'),
      `insert into event_change (event_id, starts_at, ends_at, description, host_name, capacity, approval_request_id)
       select id, starts_at, ends_at, 'x', 'x', 1, '${id}' from event where id = ${event('draft event')}`,
    ],
    [
      'a guest who did not confirm',
      'confirmed address',
      `insert into registration (event_id, guest_id, full_name, email) select event_id, id, full_name, email from event_guest where event_id = ${event('open event')} and confirmed_at is null`,
    ],
    [
      'a message to a guest inside the portal',
      'notification_guest_email',
      `insert into notification (kind, recipient_guest_id, dedupe_key, target_type, target_id, in_portal) select 'event.registered', id, 'T', 'event', event_id, true from event_guest limit 1`,
    ],
    [
      'an attendance rule changed after someone chose it',
      'permission denied',
      `update attendance_rule set minimum_minutes = 1`,
    ],
    ['registering for a draft', 'published event', register('draft event', 'x@example.test')],
    ['registering twice', 'one_per_email', register('finished event', 'ADA@example.test')],
    [
      'one member with two addresses',
      'one_per_member',
      register('finished event', 'y@example.test', member('Ada')),
    ],
    ['a full event', 'event is full', register('full event', 'x@example.test')],
    [
      'the same attendance file twice',
      'attendance_import_content',
      `do $$ declare open_event uuid; first uuid; begin
        select id into open_event from event where title like '%open event';
        insert into attendance_import (event_id, source, content_sha256)
          values (open_event, 'csv', repeat('a', 64)) returning id into first;
        insert into attendance_import (event_id, source, content_sha256, replaces_id, replace_reason)
          values (open_event, 'csv', repeat('a', 64), first, 'x');
      end $$`,
    ],
    [
      'a second attendance report beside the first',
      'replaces the current one',
      `insert into attendance_import (event_id, source, content_sha256) select event_id, source, repeat('b', 64) from attendance_import limit 1`,
    ],
    [
      'a new attendance report after people were judged',
      'already judged',
      `insert into attendance_import (event_id, source, content_sha256, replaces_id, replace_reason) select event_id, source, repeat('b', 64), id, 'x' from attendance_import limit 1`,
    ],
    [
      'attendance of an event that was never published',
      'took place',
      `insert into attendance_import (event_id, source, content_sha256) select id, 'csv', repeat('b', 64) from event where status = 'draft' limit 1`,
    ],
    ['a deleted Zoom task', 'permission denied', `delete from zoom_sync`],
    [
      'a Zoom task moved to another place',
      'cannot be changed',
      `update zoom_sync set event_id = gen_random_uuid()`,
    ],
    [
      'changed attendance times',
      'cannot be changed',
      `update attendance_entry set left_at = now()`,
    ],
    ['a match', 'accepted', attended, answer('matched', visitor)],
    [
      'a corrected match',
      'accepted',
      attended,
      answer('matched', visitor),
      answer('not_registered'),
      // The row follows the newest answer.
      `select 1 from attendance_entry where event_id = ${event('open event')} and set_aside = 'not_registered' and registration_id is null having count(*) = 3`,
    ],
    [
      'a match without a recorded answer',
      'only through attendance_review',
      attended,
      `update attendance_entry set registration_id = ${visitor}, match_reason = 'x' where event_id = ${event('open event')}`,
    ],
    [
      'a match with someone of another event',
      'attendance_review_registration_fk',
      attended,
      answer('matched', registration('Bayo')),
    ],
    ['a changed answer', 'permission denied', `update attendance_review set reason = 'x'`],
    [
      'an answer after the list was sent',
      'already sent',
      `insert into attendance_review (entry_id, event_id, outcome, basis, reason, decided_by)
       select id, event_id, 'repeat', 'person', 'x', ${person('education-team')} from attendance_entry where event_id = ${event('finished event')}`,
    ],
    [
      'an exception for someone who attended',
      'accepted',
      attended,
      answer('matched', visitor),
      except,
    ],
    ['an exception without attendance', 'needs attendance', attended, except],
    [
      'an exception with another reason afterwards',
      'cannot be changed',
      attended,
      answer('matched', visitor),
      except,
      `update eligibility_exception set reason = 'y' where event_id = ${event('open event')}`,
    ],
    ['a rule without a request', 'approval request', newRule.replace(`'${id}'`, 'null')],
    [
      'an event with a rule that waits',
      'approved attendance rule',
      request(id, 'attendance_rule'),
      newRule,
      giveRule,
    ],
    [
      'an event with other minutes than its rule',
      'approved attendance rule',
      request(id, 'attendance_rule'),
      newRule,
      decide(id, 'membership-director'),
      giveRule.replace('minutes = 30', 'minutes = 10'),
    ],
    [
      'an event that takes an approved rule after publication',
      'accepted',
      request(id, 'attendance_rule'),
      newRule,
      decide(id, 'membership-director'),
      giveRule,
    ],
    [
      'a list while a row waits for an answer',
      'still wait',
      request(id, 'attendance_rule'),
      newRule,
      decide(id, 'membership-director'),
      giveRule,
      attended,
      answer('matched', visitor, 'row_number < 3'),
      release.replace(id, other),
      listFor('open event').replace(`'${id}'`, `'${other}'`),
    ],
    [
      'a list by another rule',
      'rule of its event',
      release,
      listFor(
        'finished event',
        `(select id from attendance_rule where version = 2 and name like 'SAMPLE%')`,
      ),
    ],
    [
      'two lists that wait',
      'already waits',
      release,
      batch,
      request(third, 'certificate_release'),
      batch.replace(other, third).replace(id, third),
    ],
    [
      'an exception without any time',
      'eligibility_decision_seconds',
      judge('Bayo', 0, 45, 'exception')
        .replace('outcome,', 'seconds_attended, outcome, reason,')
        .replace(`'exception',`, `0, 'exception', 'x',`),
    ],
    [
      'too few minutes called eligible',
      'eligibility_decision_rule',
      judge('Bayo', 20, 45, 'eligible'),
    ],
    ['an attendance rule nobody set', 'attendance rule', judge('Bayo', 20, 10, 'eligible')],
    ['an exception without a reason', 'decision_reason', judge('Bayo', 20, 45, 'exception')],
    ['listing someone not eligible', 'only eligible people', release, batch, list('Bayo')],
    [
      'a certificate without approval',
      'approval is not complete',
      release,
      batch,
      list('Ada'),
      certify('T'),
    ],
    [
      'a second valid certificate',
      'certificate_one_valid',
      release,
      batch,
      list('Ada'),
      approved,
      certify('T'),
    ],
    [
      'a repeated certificate number',
      'certificate_number',
      ...revoke,
      release,
      batch,
      list('Ada'),
      approved,
      certify('SAMPLE-CERT-3'),
    ],
    [
      'a new certificate after revocation',
      'accepted',
      ...revoke,
      release,
      batch,
      list('Ada'),
      approved,
      certify('T'),
    ],
    ...(
      [
        ['another name', { recipient_name: `'Someone Else'` }],
        ['credit that nobody approved', { credit_type: `'CCE'`, credit_wording: `'One hour'` }],
        ['minutes that the design leaves out', { minutes_attended: '60' }],
        ['another event title', { event_title: `'Something else'` }],
      ] as const
    ).map(([name, more]): [string, string, ...string[]] => [
      `a certificate with ${name}`,
      'exactly what was approved',
      ...revoke,
      release,
      batch,
      list('Ada'),
      approved,
      certify('T', more),
    ]),
    [
      'a certificate for a list without a design',
      'needs the design',
      ...revoke,
      release,
      listFor('finished event', 'e.attendance_rule_id', 'null'),
      list('Ada'),
      approved,
      certify('T', { template_id: design }),
    ],
    [
      'a list with a design that nobody approved',
      'approved certificate design',
      request(third, 'certificate_template'),
      `insert into certificate_template (name, version, title, lead, statement, show_minutes, approval_request_id, created_by) values ('T', 1, 'x', 'x', 'x', false, '${third}', ${person('education-team')})`,
      release,
      listFor(
        'finished event',
        'e.attendance_rule_id',
        `(select id from certificate_template where name = 'T')`,
      ),
    ],
    [
      'credit without its authority',
      'certificate_batch_credit',
      release,
      batch
        .replace('template_id, approval', 'template_id, credit_type, approval')
        .replace(`'SAMPLE%')`, `'SAMPLE%'), 'CCE'`),
    ],
    ['a certificate revoked without approval', 'only by an approved change', end],
    [
      'a certificate revoked before the approval',
      'only by an approved change',
      change,
      askEnd,
      end,
    ],
    ['a correction', 'accepted', change, askName, agreed, end, replace('Ada T. Example')],
    [
      'a correction with another name than approved',
      'exactly what was approved',
      change,
      askName,
      agreed,
      end,
      replace('Ada U. Example'),
    ],
    [
      'a second replacement',
      'certificate_',
      change,
      askName,
      agreed,
      end,
      replace('Ada T. Example'),
      replace('Ada T. Example').replace(`'T'`, `'U'`),
    ],
    ['a replacement after a withdrawal', 'approved correction', ...revoke, replace('Ada Example')],
    [
      'a second change while one waits',
      'already waits',
      change,
      askEnd,
      request(id, 'certificate_change'),
      askEnd.replace(third, id),
    ],
    ['a changed design', 'permission denied', `update certificate_template set title = 'x'`],
    [
      'a certificate with another kind of file',
      'needs a certificate file',
      `update certificate set status = 'ready', file_id = (select id from stored_file where kind <> 'certificate' limit 1) where id = ${ofAda}`,
    ],
    [
      'a certificate called ready without a file',
      'certificate_document',
      `update certificate set status = 'ready' where id = ${ofAda}`,
    ],
    [
      'eligibility changed after listing',
      'decided again',
      ...revoke,
      release,
      batch,
      list('Ada'),
      approved,
      judge('Ada', 20, 45, 'not_eligible')
        .replace('decided_by)', 'decided_by, decided_at)')
        .replace(/\)$/, `, now() + interval '1 minute')`),
      certify('T'),
    ],
    [
      'a changed certificate name',
      'cannot be changed',
      `update certificate set recipient_name = 'x'`,
    ],
  ]);
});

describe('governance and messages', () => {
  // The sample meeting only: other test files add meetings to the same database.
  const meeting = `minutes_id = (select id from minutes where reference = 'SAMPLE-MIN-1')`;
  const approveMinutes = `update minutes_version set approved_at = now() where version = 2 and ${meeting}`;
  const attach = `update minutes_version set approval_request_id = '${id}' where version = 2 and ${meeting}`;
  const ask = request(id, 'minutes', 'secretary');
  const follow = (reference: string, version: number) =>
    `insert into decision (reference, version, summary, decided_on, supersedes_id, recorded_by)
     select '${reference}', ${version}, 'x', now(), id, recorded_by from decision where version = 2 and reference = 'SAMPLE-DEC-1'`;
  cases([
    ['approved minutes', 'accepted', ask, attach, decide(id, 'president'), approveMinutes],
    ['minutes without approval', 'approval is not complete', ask, attach, approveMinutes],
    [
      'changed approved minutes',
      'cannot be changed',
      `update minutes_version set change_note = 'x' where version = 1`,
    ],
    [
      'a repeated minutes version',
      'minutes_version_number',
      `insert into minutes_version (minutes_id, version, file_id, drafted_by) select minutes_id, version, file_id, drafted_by from minutes_version limit 1`,
    ],
    ['the next version of a decision', 'accepted', follow('SAMPLE-DEC-1', 3)],
    [
      'a decision from minutes that nobody approved',
      'only from approved minutes',
      `insert into decision (reference, summary, decided_on, minutes_version_id, recorded_by)
       select 'T', 'x', now(), v.id, v.drafted_by from minutes_version v where v.version = 2 and v.${meeting}`,
    ],
    ['a meeting changed in place', 'permission denied', `update minutes set meeting_title = 'x'`],
    ['deleted minutes', 'permission denied', `delete from minutes_version`],
    [
      'the file of a meeting removed',
      'until a retention rule is approved',
      `update stored_file set removed_at = now(), remove_reason = 'x' where id = (select file_id from minutes_version limit 1)`,
    ],
    [
      'the attachment of a meeting removed',
      'until a retention rule is approved',
      `update stored_file set removed_at = now(), remove_reason = 'x' where id = (select file_id from minutes_attachment limit 1)`,
    ],
    [
      'a file used by another meeting',
      'belongs to one meeting',
      `insert into minutes_version (minutes_id, version, file_id, drafted_by)
       select m.id, 9, v.file_id, v.drafted_by from minutes m, minutes_version v where m.id <> v.minutes_id limit 1`,
    ],
    [
      'an attachment added after sending',
      'keeps its attachments',
      ask,
      attach,
      `insert into minutes_attachment (minutes_version_id, file_id, label, is_private)
       select v.id, a.file_id, 'x', false from minutes_version v, minutes_attachment a where v.version = 2 and v.${meeting} limit 1`,
    ],
    [
      'minutes approved by someone who helped to write them',
      'helped to write',
      ask,
      `insert into minutes_version (minutes_id, version, file_id, drafted_by)
       select minutes_id, 3, file_id, ${person('president')} from minutes_version where version = 2 and ${meeting}`,
      `update minutes_version set approval_request_id = '${id}' where version = 3 and ${meeting}`,
      decide(id, 'president'),
      `update minutes_version set approved_at = now() where version = 3 and ${meeting}`,
    ],
    [
      'officers-only minutes closed to the Board',
      'opened to the Board',
      `insert into minutes_closure (minutes_version_id, reason, closed_by) select id, 'x', drafted_by from minutes_version where version = 2 and ${meeting}`,
    ],
    [
      'a decision joined to a request that waits',
      'only to an answered request',
      ask,
      `insert into decision_link (decision_id, approval_request_id, note, linked_by) select id, '${id}', 'x', recorded_by from decision limit 1`,
    ],
    ['a rewritten link', 'cannot be changed', `update decision_link set note = 'x'`],
    ['a decision that follows another one', 'own previous version', follow('OTHER', 3)],
    [
      'the same message queued twice',
      'dedupe_key',
      `insert into notification (dedupe_key, kind, target_type, target_id) values ('SAMPLE-welcome-1', 'x', 'member', '1')`,
    ],
  ]);
});

describe('transaction boundaries', () => {
  it('leaves nothing behind when a later step fails', async () => {
    const reference = `T-${randomUUID()}`;
    const work = async (tx: Transaction) => {
      await tx.execute(
        sql.raw(
          `insert into invoice (reference, member_id, currency, total_minor) values ('${reference}', ${member('Ada')}, 'NGN', 5)`,
        ),
      );
      await tx.execute(sql.raw(allocate('CLEAR', 'DUE', 1)));
    };
    await expect(db.transaction(work)).rejects.toThrow();
    const left = await db
      .select()
      .from(schema.invoice)
      .where(eq(schema.invoice.reference, reference));
    expect(left).toEqual([]);
  });
});
