import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccessError,
  applyDueHandovers,
  countHandoversToDecide,
  countSupportToDecide,
  decideHandover,
  decideSupportAccess,
  endSupportAccess,
  getHandover,
  getHandoverChoices,
  listHandovers,
  listSupportAccess,
  readSupportRecord,
  recordDecision,
  removeRole,
  requestHandover,
  requestRecovery,
  requestSupportAccess,
  stopHandover,
} from '@/modules/governance';
import { assignTransfer } from '@/modules/finance';
import { askPrivacy, assignPrivacy } from '@/modules/identity';
import { assignApplication, getApplicationForReview } from '@/modules/membership';
import { createPasswordLink } from '@/platform/auth/links';
import { confirmEmailChange, createEmailChangeLink } from '@/platform/auth/email-change';
import type { Env } from '@/platform/config/env';
import { getDatabase, type Database, type Transaction } from '@/platform/database/client';
import {
  account,
  applicationAssignment,
  approvalDecision,
  approvalRequest,
  auditEvent,
  bankEntry,
  bankStatement,
  decision,
  delegation,
  emailChange,
  handoverCase,
  member,
  minutesVersion,
  notification,
  privacyRequest,
  privacyRequestStep,
  roleAssignment,
  roleHandover,
  storedFile,
  supportAccess,
  transferAssignment,
  user,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
import { stopSender } from '@/platform/jobs/client';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createSampleAccounts, createSampleRecords } from '../../scripts/sample-data';
import { actorWith } from '../actor';
import { newFile, readyApplicant, rowOf, send } from './applicants';
import { browser, createPerson, enrol, lastEmailTo, sessionsOf } from './people';

// Every person, minute reference and case is invented. Who agrees is a default until ICF Nigeria decides (D15).
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const offices = ['president', 'membership_director', 'secretary'] as const;

/** Somebody with a role who has set up two-step verification, so that they count as able to act. */
async function ready(inside: Database, ...held: Role[]) {
  const id = randomUUID();
  const email = `${id}@example.test`;
  await inside.insert(user).values({
    id,
    name: `Synthetic ${id.slice(0, 6)}`,
    email,
    emailVerified: true,
    twoFactorEnabled: true,
  });
  for (const role of held)
    await inside.insert(roleAssignment).values({ userId: id, role, grantReason: 'test' });
  return { ...actorWith(held, { userId: id }), email };
}
type Person = Awaited<ReturnType<typeof ready>>;
const codeOf = (work: Promise<unknown>) =>
  work.then(
    () => 'ok',
    (error: unknown) => {
      if (error instanceof AccessError) return error.code;
      throw error;
    },
  );
const roleOf = async (userId: string, role: Role, inside: Database = db) =>
  (
    await inside
      .select()
      .from(roleAssignment)
      .where(and(eq(roleAssignment.userId, userId), eq(roleAssignment.role, role)))
      .orderBy(desc(roleAssignment.createdAt))
  )[0]!;
const newEmail = () => `new-${randomUUID()}@example.test`;
const day = (offset: number) =>
  new Date(Date.now() + 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);

async function ask(
  actor: Actor,
  leaving: Actor,
  email: string,
  more: Record<string, unknown> = {},
  inside: Database = db,
) {
  return requestHandover(inside, actor, {
    assignment: (await roleOf(leaving.userId, leaving.roles[0]!, inside)).id,
    name: 'Incoming Example',
    email,
    evidence: 'SAMPLE minute 12',
    reason: 'The term has ended',
    ...more,
  });
}
const answer = (
  actor: Actor,
  handover: string,
  verdict: 'approved' | 'returned' = 'approved',
  inside: Database = db,
) => decideHandover(inside, actor, { handover, decision: verdict, reason: 'Read the minute' });
const rowOfHandover = async (id: string, inside: Database = db) =>
  (await inside.select().from(roleHandover).where(eq(roleHandover.id, id)))[0]!;

/** Runs the work where only the people it creates hold the offices, and undoes everything afterwards. */
async function alone(work: (inside: Database, tx: Transaction) => Promise<void>) {
  const undo = new Error('undo');
  await expect(
    db.transaction(async (tx) => {
      await tx
        .update(roleAssignment)
        .set({ revokedAt: new Date(), revokeReason: 'Test' })
        .where(
          and(
            inArray(roleAssignment.role, [...offices, 'it_admin']),
            isNull(roleAssignment.revokedAt),
          ),
        );
      await work(tx as unknown as Database, tx);
      throw undo;
    }),
  ).rejects.toBe(undo);
}
/** What the database itself says when a rule is broken past the app. */
const refusalOf = async (tx: Transaction, work: (inner: Transaction) => Promise<unknown>) => {
  try {
    await tx.transaction(work);
  } catch (error) {
    return String(((error as Error).cause as Error | undefined)?.message ?? error);
  }
  return 'accepted';
};

let president: Person;
let secretary: Person;
let director: Person;
let it1: Person;
beforeEach(async () => {
  settings.current = {};
  president ??= await ready(db, 'president');
  secretary ??= await ready(db, 'secretary');
  director ??= await ready(db, 'membership_director');
  it1 ??= await ready(db, 'it_admin');
});
afterEach(() => vi.useRealTimers());
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

describe('a leadership handover', () => {
  it('waits for approval, then ends the old role, starts the new one and moves the cases in one step', async () => {
    await createSampleAccounts(db, 'x');
    await createSampleRecords(db);
    const old = await createPerson('membership_director');
    const oldActor = actorWith(['membership_director'], { userId: old.id });
    const { client } = await enrol(old.email);
    const incoming = newEmail();

    // Two open applications and a privacy request that the person who leaves looks after.
    const cases = [];
    for (let index = 0; index < 2; index += 1) {
      const applicant = await readyApplicant();
      await send(applicant.actor);
      const { id, reference } = await rowOf(applicant.id);
      const view = await getApplicationForReview(db, oldActor, reference);
      await assignApplication(db, oldActor, { reference, version: view!.version, owner: old.id });
      cases.push({ id, reference });
    }
    const asker = await createPerson('member');
    const privacy = await askPrivacy(db, actorWith(['member'], { userId: asker.id }), {
      kind: 'copy',
      details: 'Invented words about data',
    });
    await assignPrivacy(db, oldActor, { request: privacy, owner: old.id });
    const [version] = await db
      .select({ id: minutesVersion.id })
      .from(minutesVersion)
      .where(sql`${minutesVersion.approvedAt} is not null`)
      .limit(1);
    const reference = await recordDecision(db, secretary, {
      summary: 'Invented decision about the welcome pack',
      decidedOn: '2026-02-03',
      owner: old.id,
      dueOn: '',
      status: 'open',
      minutes: version!.id,
    });
    // Unused links and a delegation.
    const link = await createPasswordLink(db, old.id, 1);
    const [change] = await db
      .insert(emailChange)
      .values({
        userId: old.id,
        oldEmail: old.email,
        newEmail: newEmail(),
        expiresAt: new Date(Date.now() + 3_600_000),
      })
      .returning();
    const changeLink = await createEmailChangeLink(db, change!.id);
    // An attempt whose answer was lost may have arrived, so the next one must not end its link.
    expect(await createEmailChangeLink(db, change!.id)).toBe(changeLink);
    await db.insert(delegation).values({
      fromUserId: old.id,
      toUserId: asker.id,
      permission: 'application:prepare',
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 86_400_000),
      reason: 'test',
      approvedBy: president.userId,
    });

    const id = await ask(secretary, oldActor, incoming.toUpperCase());
    expect(await getActiveRoles(db, old.id)).toEqual(['membership_director']);
    expect(await client.session()).not.toBeNull();
    expect(await db.select().from(user).where(eq(user.email, incoming))).toEqual([]);
    const before = await getHandover(db, president, id);
    expect(before).toMatchObject({
      status: 'waiting',
      decider: 'authoriser',
      canDecide: true,
      canStop: false,
      hasPassword: false,
      twoStep: false,
    });
    expect(before!.cases.map((one) => [one.kind, one.reference, one.stays])).toEqual([
      ...cases.map((one) => ['application', one.reference, false]).sort(),
      ['privacy_request', null, false],
      ['decision', reference, false],
    ]);

    await answer(president, id);

    // The person who left: no role, no session, no way back through an old link.
    expect(await getActiveRoles(db, old.id)).toEqual([]);
    expect(await client.session()).toBeNull();
    expect(await sessionsOf(old.id)).toEqual([]);
    const token = new URL(link).searchParams.get('token');
    const reset = await browser().post('/reset-password', { token, newPassword: 'a-new-secret-1' });
    expect(reset.status).toBe(400);
    expect(await confirmEmailChange(db, new URL(changeLink).searchParams.get('token'))).toEqual({
      ok: false,
    });
    const [given] = await db.select().from(delegation).where(eq(delegation.fromUserId, old.id));
    expect(given!.revokedAt).not.toBeNull();
    // The account stays, with its own password and two-step verification.
    const again = await browser().post('/sign-in/email', {
      email: old.email,
      password: 'synthetic-password-1',
    });
    expect(again.body).toMatchObject({ twoFactorRedirect: true });

    // The person who comes in: their own account, a link, and no password that anybody else knows.
    const [next] = await db.select().from(user).where(eq(user.email, incoming));
    expect(await getActiveRoles(db, next!.id)).toEqual(['membership_director']);
    expect(await db.select().from(account).where(eq(account.userId, next!.id))).toEqual([]);
    expect(await lastEmailTo(incoming, 'access.invited')).toContain('/reset-password?token=');

    // The cases moved, and what happened before keeps its name.
    for (const one of cases) {
      const owners = await db
        .select({ to: applicationAssignment.assignedTo, by: applicationAssignment.assignedBy })
        .from(applicationAssignment)
        .where(eq(applicationAssignment.applicationId, one.id))
        .orderBy(applicationAssignment.assignedAt);
      expect(owners).toEqual([
        { to: old.id, by: old.id },
        { to: next!.id, by: president.userId },
      ]);
    }
    const [request] = await db.select().from(privacyRequest).where(eq(privacyRequest.id, privacy));
    expect(request).toMatchObject({ assignedTo: next!.id, status: 'assigned', settledAt: null });
    expect(
      (
        await db
          .select({ to: privacyRequestStep.assignedTo })
          .from(privacyRequestStep)
          .where(eq(privacyRequestStep.requestId, privacy))
          .orderBy(privacyRequestStep.createdAt)
      ).map((step) => step.to),
    ).toEqual([null, old.id, next!.id]);
    const versions = await db
      .select()
      .from(decision)
      .where(eq(decision.reference, reference))
      .orderBy(decision.version);
    expect(versions.map((one) => [one.ownerId, one.recordedBy])).toEqual([
      [old.id, secretary.userId],
      [next!.id, president.userId],
    ]);
    expect(versions[1]!.summary).toBe(versions[0]!.summary);

    // The record of it.
    const done = await getHandover(db, secretary, id);
    expect(done).toMatchObject({ status: 'done', canDecide: false, canStop: false });
    expect(done!.cases).toHaveLength(4);
    const removed = await roleOf(old.id, 'membership_director');
    expect(removed).toMatchObject({
      revokedBy: president.userId,
      removalReviewedBy: secretary.userId,
      revokeReason: 'Handover: SAMPLE minute 12',
    });
    const history = await db
      .select()
      .from(auditEvent)
      .where(inArray(auditEvent.targetId, [id, old.id, next!.id]))
      .orderBy(auditEvent.id);
    const step = (action: string) => history.find((one) => one.action === action);
    expect(step('handover.requested')).toMatchObject({
      actorId: secretary.userId,
      reason: 'The term has ended',
    });
    expect(step('handover.approved')).toMatchObject({
      actorId: president.userId,
      reason: 'Read the minute',
    });
    expect(step('role.revoked')!.metadata).toMatchObject({
      role: 'membership_director',
      sessions: 1,
      links: 2,
      delegations: 1,
    });
    expect(step('role.granted')).toMatchObject({ targetId: next!.id });
    expect(step('handover.completed')!.metadata).toMatchObject({
      application: 2,
      privacy_request: 1,
      decision: 1,
    });
    expect(JSON.stringify(history.map(({ reason, metadata }) => [reason, metadata]))).not.toContain(
      incoming,
    );

    // The person who left can do nothing with their old rights, even in a page that is still open.
    expect(await codeOf(answer(oldActor, id))).toBe('not_allowed');
    await expect(
      assignPrivacy(db, actorWith(['member'], { userId: old.id }), {
        request: privacy,
        owner: old.id,
      }),
    ).rejects.toThrow('not_allowed');
  });

  it('leaves behind a case that is about the new person', async () => {
    const old = await ready(db, 'membership_support');
    const applicant = await readyApplicant();
    await send(applicant.actor);
    const { id: application, reference } = await rowOf(applicant.id);
    const view = await getApplicationForReview(db, director, reference);
    await assignApplication(db, director, {
      reference,
      version: view!.version,
      owner: old.userId,
    });
    const id = await ask(secretary, old, applicant.email);
    await answer(president, id);
    expect((await getHandover(db, director, id))!.cases).toEqual([
      { kind: 'application', reference, stays: true },
    ]);
    const owners = await db
      .select({ to: applicationAssignment.assignedTo })
      .from(applicationAssignment)
      .where(eq(applicationAssignment.applicationId, application));
    expect(owners).toEqual([{ to: old.userId }]);
    // Somebody else in the team takes it.
    const now = await getApplicationForReview(db, director, reference);
    await assignApplication(db, director, {
      reference,
      version: now!.version,
      owner: director.userId,
    });
  });

  it('moves bank transfers of Finance support that nobody has recorded', async () => {
    const old = await ready(db, 'finance_support');
    const finance = await ready(db, 'finance_director');
    const [statement] = await db
      .insert(bankStatement)
      .values({
        fileSha256: randomUUID().replaceAll('-', '').repeat(2),
        accountLabel: 'Invented',
        currency: 'NGN',
        startsOn: '2026-02-01',
        endsOn: '2026-02-28',
        openingMinor: 0n,
        closingMinor: 1_000n,
        importedBy: finance.userId,
      })
      .returning();
    const [entry] = await db
      .insert(bankEntry)
      .values({
        statementId: statement!.id,
        lineNumber: 1,
        externalKey: randomUUID(),
        bookedOn: '2026-02-03',
        amountMinor: 1_000n,
        currency: 'NGN',
        narration: 'Invented',
      })
      .returning();
    await assignTransfer(db, finance, {
      transfer: entry!.id,
      person: old.userId,
      reason: 'Yours to look at',
    });
    const incoming = await ready(db);
    const id = await ask(director, old, incoming.email);
    await answer(secretary, id);
    const [newest] = await db
      .select()
      .from(transferAssignment)
      .where(eq(transferAssignment.bankEntryId, entry!.id))
      .orderBy(desc(transferAssignment.createdAt));
    expect(newest).toMatchObject({ assignedTo: incoming.userId, assignedBy: secretary.userId });
    expect(await db.select().from(handoverCase).where(eq(handoverCase.handoverId, id))).toEqual([
      expect.objectContaining({ kind: 'bank_transfer', outcome: 'moved', recordId: entry!.id }),
    ]);
  });

  it('happens on its day, once, whatever the worker does', async () => {
    const old = await ready(db, 'education_director', 'member');
    const incoming = newEmail();
    const id = await ask(secretary, old, incoming, { startsOn: day(3) });
    await answer(president, id);
    expect(await getActiveRoles(db, old.userId)).toHaveLength(2);
    const { incomingUserId } = await rowOfHandover(id);
    expect(await getActiveRoles(db, incomingUserId!)).toEqual([]);
    // Time to choose a password and set up a phone before the day.
    expect(await lastEmailTo(incoming, 'handover.invited')).toContain('/reset-password?token=');
    await applyDueHandovers(db);
    expect((await getHandover(db, president, id))!.status).toBe('scheduled');
    expect(
      await refusalOf(db as unknown as Transaction, (tx) =>
        tx.update(roleHandover).set({ appliedAt: new Date() }).where(eq(roleHandover.id, id)),
      ),
    ).toMatch(/before its day|role_handover_applied/);

    // The day comes. Only the database owner could move it, so the copy of the test is made that way.
    await moveDay(id, '2 minutes');
    expect((await getHandover(db, president, id))!.overdue).toBe(true);
    const runs = await Promise.all([1, 2, 3].map(() => applyDueHandovers(db)));
    expect(runs.reduce((sum, run) => sum + run.done, 0)).toBe(1);
    expect((await applyDueHandovers(db)).done).toBe(0);
    expect(await getActiveRoles(db, old.userId)).toEqual(['member']);
    expect(await getActiveRoles(db, incomingUserId!)).toEqual(['education_director']);
    const granted = await db
      .select()
      .from(roleAssignment)
      .where(eq(roleAssignment.userId, incomingUserId!));
    expect(granted).toHaveLength(1);
    expect(await sentKinds(old.userId)).toContain('access.role_ended');
  });

  it('can be withdrawn while it waits and cancelled before its day, and then nothing changes', async () => {
    const old = await ready(db, 'board_member');
    const first = await ask(secretary, old, newEmail());
    expect(await codeOf(stop(director, first))).toBe('needs_other_officer');
    await stop(secretary, first);
    expect(await codeOf(answer(president, first))).toBe('not_open');

    const second = await ask(secretary, old, newEmail(), { startsOn: day(2) });
    await answer(president, second);
    expect(await codeOf(stop(it1, second))).toBe('not_allowed');
    await stop(director, second);
    expect(await codeOf(stop(director, second))).toBe('not_open');
    await moveDay(second, '2 minutes');
    await applyDueHandovers(db);
    expect(await getActiveRoles(db, old.userId)).toEqual(['board_member']);
    expect((await getHandover(db, director, second))!.status).toBe('cancelled');
  });
});

/** Tests cannot wait for a day. The owner of the database moves it, which the app itself cannot do. */
async function moveDay(id: string, ago: string) {
  const { Client } = await import('pg');
  const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
  await owner.connect();
  try {
    await owner.query('begin');
    await owner.query('alter table role_handover disable trigger role_handover_guard');
    await owner.query(
      `update role_handover set effective_at = now() - $2::interval where id = $1`,
      [id, ago],
    );
    await owner.query('alter table role_handover enable trigger role_handover_guard');
    await owner.query('commit');
  } finally {
    await owner.end();
  }
}
const stop = (actor: Actor, handover: string, inside: Database = db) =>
  stopHandover(inside, actor, { handover, reason: 'The Board changed its mind' });
const sentKinds = async (userId: string) =>
  (
    await db
      .select({ kind: notification.kind })
      .from(notification)
      .where(eq(notification.recipientUserId, userId))
  ).map((row) => row.kind);

describe('who agrees', () => {
  it('is any two of the three offices, and nobody else', async () => {
    const pairs = [
      [president, director],
      [director, secretary],
      [secretary, president],
    ] as const;
    for (const [first, second] of pairs) {
      const old = await ready(db, 'education_team');
      const id = await ask(first, old, newEmail());
      expect(await codeOf(answer(first, id))).toBe('needs_other_officer');
      expect(await codeOf(answer(it1, id))).toBe('needs_other_officer');
      const same = await ready(db, first.roles[0]!);
      expect(await codeOf(answer(same, id))).toBe('needs_other_officer');
      expect(await countHandoversToDecide(db, second)).toBeGreaterThan(0);
      await answer(second, id);
      expect(await getActiveRoles(db, old.userId)).toEqual([]);
    }
    const old = await ready(db, 'education_team');
    const id = await ask(secretary, old, newEmail());
    for (const role of roles) {
      const actor = await ready(db, role);
      const may = offices.some((one) => one === role);
      if (!may) {
        expect(await codeOf(ask(actor, old, newEmail())), role).toBe('not_allowed');
        expect(await codeOf(requestRecovery(db, actor, {})), role).toBe('not_allowed');
        expect(await codeOf(stop(actor, id)), role).toBe('not_allowed');
        expect(await codeOf(answer(actor, id)), role).toBe(
          role === 'it_admin' ? 'needs_other_officer' : 'not_allowed',
        );
      }
      const sees = may || role === 'it_admin';
      expect(await codeOf(listHandovers(db, actor)), role).toBe(sees ? 'ok' : 'not_allowed');
      expect(await codeOf(getHandover(db, actor, id)), role).toBe(sees ? 'ok' : 'not_allowed');
    }
    expect(await getHandoverChoices(db, it1)).toBeNull();
    expect(await getHandover(db, president, 'nonsense')).toBeNull();
    expect(await getHandover(db, president, randomUUID())).toBeNull();
  });

  it('never includes the person who leaves or the person who comes in', async () => {
    const leaving = await ready(db, 'secretary');
    expect(await codeOf(ask(leaving, leaving, newEmail()))).toBe('own_access');
    expect(await codeOf(ask(president, leaving, president.email))).toBe('own_access');
    const id = await ask(president, leaving, newEmail());
    expect(await codeOf(answer(leaving, id))).toBe('own_access');
    expect(await codeOf(stop(leaving, id))).toBe('own_access');
    expect((await getHandover(db, leaving, id))!).toMatchObject({
      canDecide: false,
      canStop: false,
    });
    await stop(president, id);

    const next = await ask(president, leaving, director.email);
    expect(await codeOf(answer(director, next))).toBe('own_access');
    // An account that appears after the request counts as well.
    await stop(president, next);
    const email = newEmail();
    const later = await ask(president, leaving, email);
    const twin = await ready(db, 'membership_director');
    await db.update(user).set({ email }).where(eq(user.id, twin.userId));
    expect(await codeOf(answer(twin, later))).toBe('own_access');
    expect(await countHandoversToDecide(db, twin)).toBe(
      (await countHandoversToDecide(db, director)) - 1,
    );
  });

  it('needs two-step verification, a recent confirmation, and an office still held', async () => {
    const old = await ready(db, 'board_member');
    const stale = { ...president, confirmedAt: new Date(Date.now() - 11 * 60_000) };
    expect(await codeOf(ask(stale, old, newEmail()))).toBe('confirmation_needed');
    expect(await codeOf(ask({ ...president, mfaVerified: false }, old, newEmail()))).toBe(
      'not_allowed',
    );
    const gone = await ready(db, 'secretary');
    const id = await ask(gone, old, newEmail());
    expect(await codeOf(answer(stale, id))).toBe('confirmation_needed');
    await removeRole(db, president, {
      assignmentId: (await roleOf(gone.userId, 'secretary')).id,
      reason: 'Left the office',
    });
    expect(await codeOf(answer(president, id))).toBe('requester_left');
    await answer(president, id, 'returned');
    expect(await getActiveRoles(db, old.userId)).toEqual(['board_member']);
    expect(await codeOf(ask(gone, old, newEmail()))).toBe('not_allowed');
  });

  it('refuses unsafe details, a shared address, and a second handover of the same role', async () => {
    const old = await ready(db, 'board_member');
    for (const more of [
      { startsOn: day(-1) },
      { startsOn: 'soon' },
      { evidence: '' },
      { reason: 'no' },
      { email: 'nope' },
      { file: randomUUID() },
      { file: await newFile(president.userId, 'clean', 'handover_evidence') },
      { file: await newFile(secretary.userId, 'rejected', 'handover_evidence') },
      { file: await newFile(secretary.userId, 'clean', 'credential') },
    ])
      expect(await codeOf(ask(secretary, old, newEmail(), more)), JSON.stringify(more)).toBe(
        'invalid_input',
      );
    expect(await codeOf(ask(secretary, old, old.email))).toBe('same_person');
    const holder = await ready(db, 'board_member');
    expect(await codeOf(ask(secretary, old, holder.email))).toBe('already_held');
    await ask(secretary, old, newEmail());
    expect(await codeOf(ask(president, old, newEmail()))).toBe('already_requested');
    const member1 = await ready(db, 'member');
    expect(await codeOf(ask(secretary, member1, newEmail()))).toBe('not_open');
    settings.current = { APP_ENV: 'production' };
    expect(await codeOf(ask(secretary, holder, newEmail()))).toBe('test_address');
  });

  it('waits until the proof has been checked, and only the three offices and IT open it', async () => {
    const old = await ready(db, 'board_member');
    const file = await newFile(secretary.userId, 'pending', 'handover_evidence');
    const id = await ask(secretary, old, newEmail(), { file });
    expect(await codeOf(answer(president, id))).toBe('file_not_ready');
    await db
      .update(storedFile)
      .set({
        scanStatus: 'clean',
        checkedAt: new Date(),
        releasedType: 'application/pdf',
        releasedSize: 1,
        releasedSha256: '0'.repeat(64),
      })
      .where(eq(storedFile.id, file));
    for (const role of roles) {
      const { decision: found } = await decideFile(db, actorWith([role]), file);
      const may = role === 'it_admin' || offices.some((one) => one === role);
      expect(found, role).toBe(may ? 'allowed' : 'denied');
    }
    settings.current = { HANDOVER_MODE: 'closed' };
    expect((await decideFile(db, president, file)).decision).toBe('denied');
    settings.current = {};
    await answer(president, id);
  });

  it('is the super admin only while neither other office is free', async () => {
    await alone(async (inside) => {
      const boss = await ready(inside, 'president');
      const leaving = await ready(inside, 'secretary');
      const admin = await ready(inside, 'it_admin');
      const id = await ask(boss, leaving, newEmail(), {}, inside);
      expect(await getHandover(inside, admin, id)).toMatchObject({
        decider: 'super_admin',
        canDecide: true,
      });
      expect(await countHandoversToDecide(inside, admin)).toBeGreaterThan(0);
      // Somebody who never set up two-step verification cannot act, so they do not block it.
      const late = await ready(inside, 'membership_director');
      await inside.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, late.userId));
      expect((await getHandover(inside, admin, id))!.decider).toBe('super_admin');
      await inside.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, late.userId));
      expect(await codeOf(answer(admin, id, 'approved', inside))).toBe('needs_other_officer');
      await inside.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, late.userId));
      expect(await codeOf(ask(admin, leaving, newEmail(), {}, inside))).toBe('not_allowed');
      await answer(admin, id, 'approved', inside);
      expect(await getActiveRoles(inside, leaving.userId)).toEqual([]);
    });
  });
});

describe('things that happen at the same time', () => {
  it('two approvals give one role', async () => {
    const old = await ready(db, 'vice_president');
    const email = newEmail();
    const id = await ask(secretary, old, email);
    const results = await Promise.all(
      [president, director, president, director].map((actor) => codeOf(answer(actor, id))),
    );
    expect(results.filter((one) => one === 'ok')).toHaveLength(1);
    expect(results.filter((one) => one === 'not_open')).toHaveLength(3);
    const [next] = await db.select().from(user).where(eq(user.email, email));
    expect(
      await db.select().from(roleAssignment).where(eq(roleAssignment.userId, next!.id)),
    ).toHaveLength(1);
  });

  it('an emergency removal during the approval leaves one clear answer', async () => {
    const old = await ready(db, 'vice_president');
    const id = await ask(secretary, old, newEmail());
    const removal = {
      assignmentId: (await roleOf(old.userId, 'vice_president')).id,
      reason: 'Lost laptop',
    };
    const [approved, removed] = await Promise.all([
      codeOf(answer(director, id)),
      codeOf(removeRole(db, president, removal)),
    ]);
    expect(approved).toBe('ok');
    expect(['ok', 'not_open']).toContain(removed);
    expect(await getActiveRoles(db, old.userId)).toEqual([]);
    expect((await roleOf(old.userId, 'vice_president')).revokedBy).toBe(
      removed === 'ok' ? president.userId : director.userId,
    );
  });

  it('officers who hand each other over cannot both succeed', async () => {
    const one = await ready(db, 'president');
    const two = await ready(db, 'secretary');
    const third = await ready(db, 'membership_director');
    const first = await ask(third, one, newEmail());
    const second = await ask(third, two, newEmail());
    const results = await Promise.all([codeOf(answer(two, first)), codeOf(answer(one, second))]);
    expect(results.sort()).toEqual(['not_allowed', 'ok']);
  });

  const given = {
    application: async () => {
      const applicant = await readyApplicant();
      await send(applicant.actor);
      const { id, reference } = await rowOf(applicant.id);
      return {
        give: async (inside: Database, owner: string) => {
          const { version } = (await getApplicationForReview(db, director, reference))!;
          await assignApplication(inside, director, { reference, version, owner });
        },
        holder: async () =>
          (
            await db
              .select()
              .from(applicationAssignment)
              .where(eq(applicationAssignment.applicationId, id))
              .orderBy(desc(applicationAssignment.assignedAt))
              .limit(1)
          )[0]!.assignedTo,
      };
    },
    'privacy request': async () => {
      const asker = await createPerson('member');
      const request = await askPrivacy(db, actorWith(['member'], { userId: asker.id }), {
        kind: 'copy',
        details: 'Invented words about data',
      });
      return {
        give: (inside: Database, owner: string) =>
          assignPrivacy(inside, director, { request, owner }),
        holder: async () =>
          (await db.select().from(privacyRequest).where(eq(privacyRequest.id, request)))[0]!
            .assignedTo,
      };
    },
  };
  it.each(Object.entries(given))(
    'an %s given to the person who leaves at that very moment never stays with them',
    async (_, create) => {
      const old = await ready(db, 'membership_support');
      const incoming = await ready(db);
      const { give, holder } = await create();
      const id = await ask(secretary, old, incoming.email);
      // Given but not yet saved when the approval arrives.
      let approval: Promise<unknown> | undefined;
      let finished = false;
      await db.transaction(async (tx) => {
        await give(tx as unknown as Database, old.userId);
        approval = answer(president, id).then(() => (finished = true));
        await new Promise((done) => setTimeout(done, 500));
        expect(finished).toBe(false);
      });
      await approval;
      expect(await holder()).toBe(incoming.userId);
      // Afterwards nobody can give the person anything.
      await expect(give(db, old.userId)).rejects.toThrow('not_team');
    },
  );
});

describe('an empty office', () => {
  const recover = (inside: Database, actor: Actor, role: Role, more = {}) =>
    requestRecovery(inside, actor, {
      role,
      name: 'Recovery Example',
      email: newEmail(),
      evidence: 'SAMPLE Board minute 13',
      reason: 'Both offices are empty',
      ...more,
    });

  it('is filled by the Membership Director and the super admin when both officers are gone', async () => {
    await alone(async (inside, tx) => {
      const md = await ready(inside, 'membership_director');
      const admin = await ready(inside, 'it_admin');
      const boss = await ready(inside, 'president');
      expect(await codeOf(recover(inside, md, 'president'))).toBe('not_vacant');
      expect(await codeOf(recover(inside, boss, 'secretary'))).toBe('not_vacant');
      // An ordinary handover that nobody can answer any more does not block the recovery.
      await ask(md, boss, newEmail(), {}, inside);
      await inside
        .update(roleAssignment)
        .set({ revokedAt: new Date(), revokeReason: 'Test' })
        .where(eq(roleAssignment.userId, boss.userId));

      settings.current = { HANDOVER_MODE: 'open' };
      expect(await codeOf(recover(inside, md, 'president'))).toBe('closed');
      expect((await getHandoverChoices(inside, md))!.vacant).toEqual([]);
      settings.current = {};
      expect((await getHandoverChoices(inside, md))!.vacant).toEqual(['president', 'secretary']);
      expect(await codeOf(recover(inside, admin, 'president'))).toBe('not_allowed');
      expect(await codeOf(recover(inside, md, 'finance_director'))).toBe('invalid_input');

      const email = newEmail();
      const id = await recover(inside, md, 'president', { email });
      expect(await codeOf(answer(md, id, 'approved', inside))).toBe('needs_other_officer');
      const second = await ready(inside, 'membership_director');
      expect(await codeOf(answer(second, id, 'approved', inside))).toBe('needs_super_admin');
      await answer(admin, id, 'approved', inside);
      const [next] = await inside.select().from(user).where(eq(user.email, email));
      expect(await getActiveRoles(inside, next!.id)).toEqual(['president']);
      expect((await rowOfHandover(id, inside)).outgoingUserId).toBeNull();

      // Until the new President is ready the other office can be filled the same way. Afterwards it cannot.
      const other = await recover(inside, md, 'secretary');
      await inside.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, next!.id));
      expect(await codeOf(answer(admin, other, 'approved', inside))).toBe('not_vacant');
      expect(
        await refusalOf(tx, (inner) =>
          inner.insert(roleHandover).values({
            kind: 'recovery',
            approvalRequestId: sql`(select approval_request_id from role_handover where id = ${other})`,
            requestedAs: 'membership_director',
            role: 'secretary',
            incomingName: 'x',
            incomingEmail: newEmail(),
            evidence: 'none',
          }),
        ),
      ).toMatch(/usual way/);
    });
  });

  it('of the last super admin is filled by two of the three offices', async () => {
    await alone(async (inside) => {
      const [boss, writer] = [await ready(inside, 'president'), await ready(inside, 'secretary')];
      const email = newEmail();
      const id = await recover(inside, writer, 'it_admin', { email });
      expect(await codeOf(answer(writer, id, 'approved', inside))).toBe('needs_other_officer');
      await answer(boss, id, 'approved', inside);
      const [next] = await inside.select().from(user).where(eq(user.email, email));
      expect(await getActiveRoles(inside, next!.id)).toEqual(['it_admin']);
      await inside.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, next!.id));
      expect(await codeOf(recover(inside, writer, 'it_admin'))).toBe('not_vacant');
    });
  });

  it('never arises from a handover: the last one able to authorise keeps the role', async () => {
    await alone(async (inside, tx) => {
      const boss = await ready(inside, 'president');
      const writer = await ready(inside, 'secretary');
      const md = await ready(inside, 'membership_director');
      // All three were agreed long ago, and their day comes while none of the new people is ready.
      const ids = [
        await due(tx, writer, md, boss),
        await due(tx, boss, md, writer),
        await due(tx, writer, boss, md),
      ];
      expect(await applyDueHandovers(inside)).toEqual({ done: 2, held: 1 });
      const holds = await Promise.all(
        [boss, writer, md].map((one) => getActiveRoles(inside, one.userId)),
      );
      expect(holds.flat()).toHaveLength(1);
      expect(
        (
          await inside
            .select()
            .from(roleHandover)
            .where(and(inArray(roleHandover.id, ids), isNull(roleHandover.appliedAt)))
        ).length,
      ).toBe(1);
      // One of the new people sets up two-step verification, and the last one follows.
      const [first] = await inside
        .select({ id: roleHandover.incomingUserId })
        .from(roleHandover)
        .where(and(inArray(roleHandover.id, ids), sql`${roleHandover.appliedAt} is not null`));
      await inside.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, first!.id!));
      expect(await applyDueHandovers(inside)).toEqual({ done: 1, held: 0 });
    });
  });
});

/** An approved handover whose day has come, written past the app because a test cannot wait for a day. */
async function due(tx: Transaction, asker: Person, approver: Person, leaving: Person) {
  const incoming = await ready(tx as unknown as Database);
  await tx.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, incoming.userId));
  const [approval] = await tx
    .insert(approvalRequest)
    .values({
      kind: 'role_handover',
      requiredApprovals: 1,
      requestedBy: asker.userId,
      reason: 'The term has ended',
    })
    .returning();
  const role = leaving.roles[0]!;
  const [row] = await tx
    .insert(roleHandover)
    .values({
      kind: 'handover',
      approvalRequestId: approval!.id,
      requestedAs: asker.roles[0] as (typeof offices)[number],
      role,
      outgoingUserId: leaving.userId,
      outgoingAssignmentId: (await roleOf(leaving.userId, role, tx as unknown as Database)).id,
      incomingUserId: incoming.userId,
      incomingName: 'Incoming Example',
      incomingEmail: incoming.email,
      effectiveAt: new Date(Date.now() - 60_000),
      evidence: 'SAMPLE minute 12',
    })
    .returning();
  await tx.insert(approvalDecision).values({
    requestId: approval!.id,
    decidedBy: approver.userId,
    actingRole: approver.roles[0]!,
    decision: 'approved',
    reason: 'Read the minute',
  });
  return row!.id;
}

describe('what the database refuses on its own', () => {
  it('a changed, deleted or half-done handover', async () => {
    const old = await ready(db, 'board_member');
    const id = await ask(secretary, old, newEmail());
    const row = await rowOfHandover(id);
    const attempt = (work: (tx: Transaction) => Promise<unknown>) =>
      refusalOf(db as unknown as Transaction, work);
    const set = (values: Partial<typeof roleHandover.$inferInsert>) =>
      attempt((tx) => tx.update(roleHandover).set(values).where(eq(roleHandover.id, id)));
    expect(await set({ incomingEmail: newEmail() })).toMatch(/cannot be changed/);
    expect(await set({ evidence: 'other' })).toMatch(/cannot be changed/);
    expect(await set({ incomingUserId: president.userId })).toMatch(/not complete/);
    expect(await attempt((tx) => tx.delete(roleHandover).where(eq(roleHandover.id, id)))).toMatch(
      /permission denied/,
    );
    const decideAs = (person: Person, actingRole: Role) =>
      attempt((tx) =>
        tx.insert(approvalDecision).values({
          requestId: row.approvalRequestId,
          decidedBy: person.userId,
          actingRole,
          decision: 'approved',
          reason: 'past the app',
        }),
      );
    expect(await decideAs(secretary, 'secretary')).toMatch(/own request/);
    expect(await decideAs(await ready(db, 'secretary'), 'secretary')).toMatch(/second one/);
    expect(await decideAs(it1, 'it_admin')).toMatch(/second one/);
    expect(await decideAs(old, 'board_member')).toMatch(/own handover/);
    expect(
      await attempt((tx) =>
        tx.insert(handoverCase).values({
          handoverId: id,
          kind: 'decision',
          recordId: 'x',
          outcome: 'moved',
        }),
      ),
    ).toMatch(/takes effect/);

    // Approved, but written as done while the old role still runs.
    const later = await ask(secretary, await ready(db, 'board_member'), newEmail(), {
      startsOn: day(1),
    });
    await answer(president, later);
    await moveDay(later, '1 minute');
    const held = await rowOfHandover(later);
    expect(
      await attempt((tx) =>
        tx
          .update(roleHandover)
          .set({ appliedAt: new Date(), roleAssignmentId: held.outgoingAssignmentId })
          .where(eq(roleHandover.id, later)),
      ),
    ).toMatch(/old role must end/);
    await stop(president, later);
  });
});

describe('support access', () => {
  async function record() {
    const person = await createPerson('member');
    const [row] = await db
      .insert(member)
      .values({
        fullName: `Synthetic record ${randomUUID().slice(0, 8)}`,
        userId: person.id,
        contactEmail: person.email,
      })
      .returning();
    return { ...person, member: row!.id, name: row!.fullName };
  }
  const wants = (actor: Actor, wanted: string, more = {}) =>
    requestSupportAccess(db, actor, {
      record: wanted,
      minutes: '30',
      reason: 'Cannot sign in, ticket 12',
      ...more,
    });
  const newest = async (memberId: string) =>
    (
      await db
        .select()
        .from(supportAccess)
        .where(eq(supportAccess.memberId, memberId))
        .orderBy(desc(supportAccess.createdAt))
    )[0]!;
  const agree = (actor: Actor, access: string, verdict = 'approved') =>
    decideSupportAccess(db, actor, { access, decision: verdict, reason: 'Known problem' });

  it('opens a few facts for a short time after somebody else agreed, and records every view', async () => {
    const person = await record();
    await wants(it1, person.email.toUpperCase());
    const { id } = await newest(person.member);
    expect(await readSupportRecord(db, it1, id)).toBeNull();
    const [seen] = await listSupportAccess(db, it1);
    expect(seen).toMatchObject({ id, name: null, status: 'waiting', canDecide: false });
    expect((await listSupportAccess(db, president)).find((row) => row.id === id)).toMatchObject({
      name: person.name,
      canDecide: true,
    });
    expect(await countSupportToDecide(db, secretary)).toBeGreaterThan(0);
    await agree(secretary, id);

    const facts = await readSupportRecord(db, it1, id);
    expect(facts).toMatchObject({
      name: person.name,
      accountEmail: person.email,
      hasPassword: true,
      twoStep: false,
      status: 'pending',
    });
    // Nothing beyond the agreed facts.
    expect(Object.keys(facts!).sort()).toEqual([
      'accountEmail',
      'addressWaiting',
      'chapterId',
      'contactEmail',
      'credentials',
      'emailVerified',
      'endsAt',
      'globalId',
      'globalStatus',
      'hasAccount',
      'hasPassword',
      'invited',
      'name',
      'sessions',
      'standing',
      'status',
      'twoStep',
    ]);
    await readSupportRecord(db, it1, id);
    const views = await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.targetId, id), eq(auditEvent.action, 'support_access.read')));
    expect(views).toHaveLength(2);
    expect(views[0]).toMatchObject({
      actorId: it1.userId,
      metadata: { member: person.member },
    });
    // Only the person who asked, and only while they hold the role.
    expect(await readSupportRecord(db, await ready(db, 'it_admin'), id)).toBeNull();
    for (const role of roles)
      if (role !== 'it_admin')
        expect(await codeOf(readSupportRecord(db, { ...it1, roles: [role] }, id)), role).toBe(
          'not_allowed',
        );

    await endSupportAccess(db, president, { access: id });
    expect(await readSupportRecord(db, it1, id)).toBeNull();
    expect(await codeOf(endSupportAccess(db, it1, { access: id }))).toBe('not_open');
  });

  it('ends by itself, and cannot be made longer', async () => {
    const person = await record();
    await wants(it1, person.email);
    const { id } = await newest(person.member);
    await agree(director, id);
    const { startsAt, endsAt } = await newest(person.member);
    expect(endsAt!.getTime() - startsAt!.getTime()).toBe(30 * 60_000);
    expect(
      await refusalOf(db as unknown as Transaction, (tx) =>
        tx
          .update(supportAccess)
          .set({ endsAt: new Date(Date.now() + 86_400_000) })
          .where(eq(supportAccess.id, id)),
      ),
    ).toMatch(/cannot be changed/);
    const { Client } = await import('pg');
    const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
    await owner.connect();
    await owner.query('begin');
    await owner.query('alter table support_access disable trigger user');
    await owner.query(
      `update support_access set starts_at = starts_at - interval '31 minutes', ends_at = ends_at - interval '31 minutes' where id = $1`,
      [id],
    );
    await owner.query('alter table support_access enable trigger user');
    await owner.query('commit');
    await owner.end();
    expect(await readSupportRecord(db, it1, id)).toBeNull();
    expect((await listSupportAccess(db, it1)).find((row) => row.id === id)).toMatchObject({
      status: 'ended',
      name: null,
      canRead: false,
    });
  });

  it('is refused to everybody else, for an own record, and without an exact match', async () => {
    const person = await record();
    for (const role of roles) {
      if (role === 'it_admin') continue;
      const actor = await ready(db, role);
      expect(await codeOf(wants(actor, person.email)), role).toBe('not_allowed');
      if (!offices.some((one) => one === role))
        expect(await codeOf(listSupportAccess(db, actor)), role).toBe('not_allowed');
    }
    const admin = await ready(db, 'it_admin', 'president');
    await db.insert(member).values({ fullName: 'Own Example', userId: admin.userId });
    expect(await codeOf(wants(admin, admin.email))).toBe('own_access');
    expect(await codeOf(wants(admin, 'nobody@example.test'))).toBe('not_found');
    expect(await codeOf(wants(admin, 'Synthetic'))).toBe('not_found');
    expect(await codeOf(wants(admin, person.email, { minutes: '240' }))).toBe('invalid_input');
    expect(await codeOf(wants({ ...admin, confirmedAt: null }, person.email))).toBe(
      'confirmation_needed',
    );
    await wants(admin, person.email);
    expect(await codeOf(wants(admin, person.email))).toBe('already_requested');
    const { id } = await newest(person.member);
    expect(await codeOf(agree(admin, id))).toBe('needs_other_officer');
    expect(await codeOf(agree(it1, id))).toBe('not_allowed');
    expect(await codeOf(endSupportAccess(db, it1, { access: id }))).toBe('not_allowed');
    // The member it is about, although an officer.
    await db.insert(roleAssignment).values({
      userId: person.id,
      role: 'secretary',
      grantReason: 'test',
    });
    const about = actorWith(['secretary'], { userId: person.id });
    expect(await codeOf(agree(about, id))).toBe('own_access');
    await agree(president, id, 'returned');
    expect(await readSupportRecord(db, admin, id)).toBeNull();
  });

  it('stops somebody who tries many addresses', async () => {
    const admin = await ready(db, 'it_admin');
    const answers = [];
    for (let index = 0; index < 21; index += 1)
      answers.push(await codeOf(wants(admin, `x${index}@example.test`)));
    expect(answers.at(-1)).toBe('too_many');
    expect(new Set(answers.slice(0, 20))).toEqual(new Set(['not_found']));
  });
});

it('does nothing at all while the setting is closed', async () => {
  const old = await ready(db, 'board_member');
  const id = await ask(secretary, old, newEmail(), { startsOn: day(1) });
  await answer(president, id);
  await moveDay(id, '1 minute');
  settings.current = { HANDOVER_MODE: 'closed' };
  expect(await codeOf(ask(secretary, old, newEmail()))).toBe('closed');
  expect(await codeOf(answer(president, id))).toBe('closed');
  expect(await codeOf(stop(president, id))).toBe('closed');
  expect(await codeOf(listHandovers(db, president))).toBe('closed');
  expect(await codeOf(requestSupportAccess(db, it1, {}))).toBe('closed');
  expect(await codeOf(listSupportAccess(db, it1))).toBe('closed');
  expect(await codeOf(readSupportRecord(db, it1, id))).toBe('closed');
  expect(await countHandoversToDecide(db, president)).toBe(0);
  expect(await countSupportToDecide(db, president)).toBe(0);
  expect(await applyDueHandovers(db)).toEqual({ done: 0, held: 0 });
  expect(await getActiveRoles(db, old.userId)).toEqual(['board_member']);
  settings.current = {};
  await applyDueHandovers(db);
  expect(await getActiveRoles(db, old.userId)).toEqual([]);
});
