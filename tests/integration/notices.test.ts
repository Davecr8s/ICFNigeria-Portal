import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  addResource,
  cancelNotice,
  countNoticesToDecide,
  countResourcesToDecide,
  decideNotice,
  decideResource,
  getInbox,
  getNotice,
  listMemberResources,
  listNotices,
  listResources,
  noticeStillNeeded,
  openOwnNotice,
  removeResource,
  saveNotice,
  sendDueNotices,
  submitNotice,
  withdrawNotice,
  type NoticeAudience,
} from '@/modules/notifications';
import { getGovernanceTotals } from '@/modules/governance';
import type { Env } from '@/platform/config/env';
import { getDatabase, type Database, type Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  auditEvent,
  chapterStatusChange,
  decision as decisionTable,
  member,
  memberNotice,
  memberResource,
  membershipTerm,
  minutes,
  minutesVersion,
  notification,
  roleAssignment,
  roleHandover,
  user,
} from '@/platform/database/schema';
import type { EmailMessage } from '@/platform/email/email';
import { decideFile } from '@/platform/files/access';
import { stopSender } from '@/platform/jobs/client';
import { createDelivery } from '@/platform/messages/deliver';
import { queueMessage } from '@/platform/messages/queue';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { newFile } from './applicants';

// Every person and every word is invented. Who writes and who approves is a default until ICF Nigeria decides (D23, D24).
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const reason = 'An invented reason';
const nowhere = '00000000-0000-4000-8000-000000000000';
const day = (offset: number) =>
  new Date(Date.now() + 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
/** A moment today in Lagos. */
const at = (time: string) => new Date(`${day(0)}T${time}:00+01:00`);

async function person(...held: Role[]) {
  const id = randomUUID();
  await db.insert(user).values({
    id,
    name: `Synthetic ${id.slice(0, 6)}`,
    email: `${id}@example.test`,
    emailVerified: true,
    twoFactorEnabled: true,
  });
  for (const role of held)
    await db.insert(roleAssignment).values({ userId: id, role, grantReason: 'test' });
  return actorWith(held, { userId: id });
}
type Status = NoticeAudience | 'suspended' | 'closed';
async function reader(
  status: Status = 'active',
  account: 'confirmed' | 'unconfirmed' = 'confirmed',
  term = true,
) {
  const actor = await person('member');
  if (account === 'unconfirmed')
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, actor.userId));
  const [row] = await db
    .insert(member)
    .values({
      fullName: `Reader ${randomUUID()}`,
      chapterId: `N-${randomUUID().slice(0, 8)}`,
      userId: actor.userId,
    })
    .returning();
  await db.insert(chapterStatusChange).values({ memberId: row!.id, toStatus: status, reason });
  if (term)
    await db.insert(membershipTerm).values({
      memberId: row!.id,
      tierCode: 'T',
      startsOn: day(-30),
      endsOn: day(300),
    });
  return { ...actor, memberId: row!.id };
}
/** Only for these tests: in the portal this needs an approved request or unpaid dues. Returns the way back. */
async function move(memberId: string, status: Status) {
  const set = async (to: string) => {
    await owner.query('alter table member disable trigger user');
    try {
      await owner.query('update member set chapter_status = $2 where id = $1', [memberId, to]);
    } finally {
      await owner.query('alter table member enable trigger user');
    }
  };
  await set(status);
  onTestFinished(() => set('active'));
}

const codeOf = (work: Promise<unknown>) =>
  work.then(
    () => 'ok',
    (error: { code?: string; message: string }) => error.code ?? error.message,
  );
/** What the database itself says when a rule is broken past the app. */
const refusalOf = async (work: (tx: Transaction) => Promise<unknown>) => {
  const undo = new Error('undo');
  try {
    await db.transaction(async (tx) => {
      await work(tx);
      throw undo;
    });
  } catch (error) {
    if (error === undo) return 'accepted';
    return String(((error as Error).cause as Error | undefined)?.message ?? error);
  }
};
const rowOf = async (id: string) =>
  (await db.select().from(memberNotice).where(eq(memberNotice.id, id)))[0]!;
const messagesOf = (notice: string, kind = 'notice.published') =>
  db
    .select()
    .from(notification)
    .where(and(eq(notification.targetId, notice), eq(notification.kind, kind)));
const messageTo = async (who: Actor, notice: string, kind?: string) =>
  (await messagesOf(notice, kind)).find((one) => one.recipientUserId === who.userId);
const eventsOf = async (id: string) =>
  db.select().from(auditEvent).where(eq(auditEvent.targetId, id)).orderBy(auditEvent.id);

const words = (more: object = {}) => ({
  title: 'Invented notice',
  body: `Invented words ${randomUUID()}`,
  audience: ['active'],
  sendOn: '',
  remindOn: '',
  ...more,
});
const write = (more: object = {}, actor: Actor = support) => saveNotice(db, actor, words(more));
const baseOf = async (id: string) => (await rowOf(id)).updatedAt.getTime();
const submit = async (notice: string, actor: Actor = support) =>
  submitNotice(db, actor, { notice, base: await baseOf(notice), reason });
const answer = async (notice: string, decision = 'approved', actor: Actor = secretary) =>
  decideNotice(db, actor, {
    notice,
    request: (await rowOf(notice)).approvalRequestId,
    decision,
    reason,
  });
async function waiting(more: object = {}) {
  const notice = await write(more);
  await submit(notice);
  return notice;
}
async function approved(more: object = {}) {
  const notice = await waiting(more);
  await answer(notice);
  return notice;
}
/** Moves the days of a notice into the past, which nothing in the app can do. */
async function backdate(notice: string, columns: string) {
  await owner.query('alter table member_notice disable trigger user');
  try {
    await owner.query(`update member_notice set ${columns} where id = $1`, [notice]);
  } finally {
    await owner.query('alter table member_notice enable trigger user');
  }
}
/** Sends one queued message as the worker would. */
async function email(id: string) {
  const sent: EmailMessage[] = [];
  const outcome = await createDelivery(
    db,
    { send: async (message) => void sent.push(message) },
    (target) => noticeStillNeeded(db, target),
  )({ notificationId: id });
  return { outcome, sent };
}

let support: Actor;
let director: Actor;
let president: Actor;
let secretary: Actor;
let board: Actor;
let ada: Awaited<ReturnType<typeof reader>>;
beforeAll(async () => {
  await owner.connect();
  support = await person('membership_support');
  director = await person('membership_director');
  president = await person('president');
  secretary = await person('secretary');
  board = await person('board_member');
  ada = await reader();
});
beforeEach(() => {
  settings.current = { NOTICES_MODE: 'open', RESOURCES_MODE: 'open' };
});
afterAll(async () => {
  // Nothing of this file may go out while another one runs the worker.
  await owner.query('alter table member_notice disable trigger user');
  await owner.query(
    `update member_notice set status = 'cancelled', settled_at = now(), cancelled_by = drafted_by, cancel_reason = 'Test over'
     where status = 'scheduled'`,
  );
  await owner.query('alter table member_notice enable trigger user');
  await stopSender();
  await owner.end();
  await db.$client.end();
});

describe('a notice to members (GOV-02)', () => {
  it('goes from words to approval to each person once, and says only that it waits', async () => {
    const [bola, away, lapsed, suspended, closed] = [
      await reader(),
      await reader('active', 'unconfirmed'),
      await reader('lapsed'),
      await reader('suspended'),
      await reader('closed'),
    ];
    const notice = await write({ title: 'Invented office hours' });
    expect(await messagesOf(notice)).toEqual([]);
    const draft = (await getNotice(db, support, notice))!;
    const active = await db.$count(member, eq(member.chapterStatus, 'active'));
    expect(draft.now!.people).toBe(active);
    expect(draft.now!.people).toBe(
      draft.now!.reached + draft.now!.unconfirmed + draft.now!.noAccount,
    );
    await submit(notice);
    expect((await sendDueNotices(db)).sent).toBe(0);
    expect(await messageTo(secretary, notice, 'notice.request_waiting')).toBeDefined();
    expect(await messageTo(support, notice, 'notice.request_waiting')).toBeUndefined();
    await answer(notice);
    expect(await rowOf(notice)).toMatchObject({
      status: 'scheduled',
      expectedCount: draft.now!.reached,
    });
    expect(await messagesOf(notice)).toEqual([]);

    expect(await sendDueNotices(db)).toMatchObject({ sent: 1, failed: 0 });
    const got = await messagesOf(notice);
    expect(got).toHaveLength(draft.now!.reached);
    expect(new Set(got.map((one) => one.recipientUserId)).size).toBe(got.length);
    const ids = got.map((one) => one.recipientUserId);
    expect(ids).toEqual(expect.arrayContaining([ada.userId, bola.userId]));
    for (const other of [away, lapsed, suspended, closed]) expect(ids).not.toContain(other.userId);
    expect(await rowOf(notice)).toMatchObject({
      status: 'sent',
      sentCount: draft.now!.reached,
      leftOutCount: draft.now!.people - draft.now!.reached,
    });
    await sendDueNotices(db);
    expect(await messagesOf(notice)).toHaveLength(got.length);

    const mine = (await messageTo(ada, notice))!;
    const { outcome, sent } = await email(mine.id);
    expect(outcome).toBe('sent');
    // An email can be read by somebody else, so neither the title nor the words are in it.
    const { body } = await rowOf(notice);
    for (const secret of ['office hours', body, ada.userId.slice(0, 6)])
      expect(JSON.stringify({ ...sent[0], to: '' })).not.toContain(secret);
    expect((await email(mine.id)).sent).toEqual([]);

    const events = await eventsOf(notice);
    expect(events.map((event) => event.action)).toEqual([
      'notice.drafted',
      'notice.sent_for_approval',
      'notice.approved',
      'notice.sent',
    ]);
    // Counts and reasons, never a person who got it or the words.
    expect(JSON.stringify(events.map(({ metadata }) => metadata))).not.toMatch(/Invented|@|Reader/);
  });

  it('may be written and answered only by the offices for it', async () => {
    const own = await waiting();
    const draft = await write();
    const jobs: [string, readonly Role[], (actor: Actor) => Promise<unknown>][] = [
      ['write', ['membership_director', 'membership_support'], (a) => saveNotice(db, a, {})],
      ['submit', ['membership_director', 'membership_support'], (a) => submitNotice(db, a, {})],
      ['withdraw', ['membership_director', 'membership_support'], (a) => withdrawNotice(db, a, {})],
      ['decide', ['president', 'secretary'], (a) => decideNotice(db, a, {})],
      [
        'cancel',
        ['membership_director', 'membership_support', 'president', 'secretary'],
        (a) => cancelNotice(db, a, {}),
      ],
    ];
    for (const role of [...roles, null]) {
      const actor = actorWith(role ? [role] : [], { userId: ada.userId });
      for (const [name, allowed, work] of jobs)
        expect(await codeOf(work(actor)), `${role} ${name}`).toBe(
          role && allowed.includes(role) ? 'invalid_input' : 'not_allowed',
        );
      const reads = role && jobs[4]![1].includes(role) ? 'ok' : 'not_allowed';
      expect(await codeOf(listNotices(db, actor)), `${role} list`).toBe(reads);
      expect(await codeOf(getNotice(db, actor, own)), `${role} read`).toBe(reads);
    }
    // Two-step sign-in and a fresh code.
    const idle = { ...secretary, confirmedAt: null } as unknown as Actor;
    expect(await codeOf(answer(own, 'approved', idle))).toBe('confirmation_needed');
    expect(await codeOf(listNotices(db, { ...secretary, mfaVerified: false }))).toBe('not_allowed');
    expect(await codeOf(answer(draft))).toBe('invalid_input'); // It was never sent for approval.
    expect(await rowOf(own)).toMatchObject({ status: 'waiting' });
  });

  it('is never approved by somebody who worked on it', async () => {
    const both = await person('membership_director', 'president');
    const notice = await write();
    await saveNotice(db, both, {
      ...words(),
      notice,
      base: await baseOf(notice),
    });
    await submit(notice);
    expect((await getNotice(db, both, notice))!.canDecide).toBe(false);
    expect(await codeOf(answer(notice, 'approved', both))).toBe('own_work');
    // The one who sends it for approval counts too.
    const second = await write();
    await submit(second, both);
    expect(await codeOf(answer(second, 'approved', both))).toBe('own_work');
    for (const [actor, more] of [
      [both, 0],
      [president, 2],
    ] as const) {
      const before = await countNoticesToDecide(db, actor);
      const others = await db.$count(memberNotice, eq(memberNotice.status, 'waiting'));
      expect(before).toBe(more ? others : others - 2);
    }
    // The database says the same without the app.
    const { approvalRequestId } = await rowOf(notice);
    const past = (decidedBy: string, actingRole: Role) =>
      refusalOf((tx) =>
        tx.insert(approvalDecision).values({
          requestId: approvalRequestId!,
          decidedBy,
          actingRole,
          decision: 'approved',
          reason,
        }),
      );
    expect(await past(both.userId, 'president')).toMatch(/worked on/);
    expect(await past(director.userId, 'membership_director')).toMatch(/does not decide/);
    expect(await past(president.userId, 'president')).toBe('accepted');
  });

  it('keeps the approved words, people and days as they were', async () => {
    const notice = await waiting();
    const save = async () =>
      codeOf(saveNotice(db, support, { ...words(), notice, base: await baseOf(notice) }));
    expect(await save()).toBe('not_open');
    await answer(notice);
    expect(await save()).toBe('not_open');
    const set = (values: Partial<typeof memberNotice.$inferInsert>) =>
      refusalOf((tx) => tx.update(memberNotice).set(values).where(eq(memberNotice.id, notice)));
    expect(await set({ title: 'Other words' })).toMatch(/only in a draft/);
    expect(await set({ audience: ['active', 'lapsed'] })).toMatch(/only in a draft/);
    expect(await set({ expectedCount: 100_000 })).toMatch(/number of people/);
    expect(await set({ status: 'draft' })).toMatch(/only when it would reach more/);
    expect(await set({ status: 'draft', title: 'Other words' })).toMatch(/only in a draft/);
    const draft = await write();
    const skip = (values: Partial<typeof memberNotice.$inferInsert>) =>
      refusalOf((tx) => tx.update(memberNotice).set(values).where(eq(memberNotice.id, draft)));
    const { approvalRequestId } = await rowOf(notice);
    expect(
      await skip({ status: 'sent', settledAt: new Date(), sentCount: 1, leftOutCount: 0 }),
    ).toMatch(/cannot go from draft to sent/);
    // An approval of other words is not an approval of these.
    expect(await skip({ status: 'waiting', approvalRequestId, expectedCount: 1 })).not.toBe(
      'accepted',
    );
    expect(await refusalOf((tx) => tx.delete(memberNotice))).not.toBe('accepted');
    // Nobody can be written to about a notice that did not go out, whatever code asks for it.
    for (const kind of ['notice.published', 'notice.reminder'] as const)
      expect(
        await refusalOf((tx) =>
          queueMessage(tx, {
            kind,
            to: ada.userId,
            about: ['member_notice', notice],
            key: randomUUID(),
          }),
        ),
      ).toMatch(/only after approval/);
  });

  it('can be returned, taken back and changed, each time with a new approval', async () => {
    const notice = await waiting();
    const first = (await rowOf(notice)).approvalRequestId;
    await answer(notice, 'returned');
    expect((await rowOf(notice)).status).toBe('draft');
    expect(await messageTo(support, notice, 'notice.settled')).toBeDefined();
    const base = await baseOf(notice);
    await saveNotice(db, director, { ...words(), notice, base });
    // Somebody else still has the old page open.
    expect(await codeOf(saveNotice(db, support, { ...words(), notice, base }))).toBe('changed');
    expect(await codeOf(submitNotice(db, support, { notice, base, reason }))).toBe('changed');
    await submit(notice);
    const second = (await rowOf(notice)).approvalRequestId;
    expect(second).not.toBe(first);
    // An answer to the earlier request does not count for the new one.
    expect(
      await codeOf(
        decideNotice(db, secretary, { notice, request: first, decision: 'approved', reason }),
      ),
    ).toBe('not_open');
    await withdrawNotice(db, director, { notice });
    expect((await rowOf(notice)).status).toBe('draft');
    expect(await codeOf(withdrawNotice(db, support, { notice }))).toBe('not_open');
    await submit(notice);
    await answer(notice);
    expect((await rowOf(notice)).status).toBe('scheduled');
  });

  it('refuses wrong words, people and days', async () => {
    for (const wrong of [
      { title: '  ' },
      { title: 'x'.repeat(121) },
      { body: 'short' },
      { body: 'x'.repeat(4001) },
      { audience: [] },
      { audience: ['suspended'] },
      { audience: ['active', 'closed'] },
      { audience: ['unpaid'] },
      { sendOn: '2026-02-30' },
    ])
      expect(await codeOf(write(wrong)), JSON.stringify(wrong)).toBe('invalid_input');
    for (const wrong of [
      { sendOn: day(-1) },
      { remindOn: day(0) },
      { sendOn: day(3), remindOn: day(3) },
      { sendOn: day(3), remindOn: day(64) },
    ])
      expect(await codeOf(write(wrong)), JSON.stringify(wrong)).toBe('wrong_day');
    expect(await codeOf(write({ sendOn: day(3), remindOn: day(63) }))).toBe('ok');
    expect(await codeOf(saveNotice(db, support, { ...words(), notice: nowhere, base: 1 }))).toBe(
      'not_found',
    );
    expect(await getNotice(db, support, nowhere)).toBeNull();
    expect(await getNotice(db, support, 'x')).toBeNull();
  });

  it('is not sent twice in the same words, also when two people try together', async () => {
    const body = `The same invented words ${randomUUID()}`;
    const [one, two] = [await write({ body }), await write({ body: `  ${body.toUpperCase()} ` })];
    const outcomes = await Promise.all([codeOf(submit(one)), codeOf(submit(two))]);
    expect(outcomes.sort()).toEqual(['ok', 'same_words']);
    const first = (await rowOf(one)).status === 'waiting' ? one : two;
    const other = first === one ? two : one;
    await answer(first);
    expect(await codeOf(submit(other))).toBe('same_words');
    await sendDueNotices(db);
    expect((await rowOf(first)).status).toBe('sent');
    expect(await codeOf(submit(other))).toBe('same_words');
    await backdate(first, `settled_at = now() - interval '31 days'`);
    expect(await codeOf(submit(other))).toBe('ok');
  });

  it('goes back to its writers when many more people would get it than were approved', async () => {
    // Pending members of other test files count too, so add as many as are over a tenth.
    await reader('pending');
    const notice = await approved({ audience: ['pending'] });
    const late = await waiting({ audience: ['pending'] });
    const { expectedCount } = await rowOf(notice);
    const most = Math.floor((expectedCount! * 11) / 10);
    for (let extra = expectedCount!; extra < most; extra += 1) await reader('pending');
    expect((await getNotice(db, secretary, late))!.grown).toBe(false);
    await reader('pending');
    expect((await getNotice(db, secretary, late))!.grown).toBe(true);
    expect(await codeOf(answer(late))).toBe('grown');
    expect(await codeOf(answer(late, 'returned'))).toBe('ok');
    expect((await sendDueNotices(db)).stopped).toBe(1);
    expect(await rowOf(notice)).toMatchObject({ status: 'draft', stoppedCount: most + 1 });
    expect(await messagesOf(notice)).toEqual([]);
    expect(await messageTo(support, notice, 'notice.settled')).toBeDefined();
    await submit(notice);
    expect(await rowOf(notice)).toMatchObject({ stoppedCount: null, expectedCount: most + 1 });
  });

  it('leaves out whoever is no longer in the audience by the time it goes out', async () => {
    const [stays, lapses, suspends] = [await reader(), await reader(), await reader()];
    const notice = await approved();
    await move(lapses.memberId, 'lapsed');
    await move(suspends.memberId, 'suspended');
    await sendDueNotices(db);
    expect((await rowOf(notice)).status).toBe('sent');
    expect(await messageTo(stays, notice)).toBeDefined();
    expect(await messageTo(lapses, notice)).toBeUndefined();
    expect(await messageTo(suspends, notice)).toBeUndefined();

    // And once more just before the email, for somebody whose status changed while it was queued.
    await move(stays.memberId, 'suspended');
    expect(await openOwnNotice(db, stays, (await messageTo(stays, notice))!.id)).toBeNull();
    const list = await getInbox(db, stays);
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain('Invented notice');
    expect(await email((await messageTo(stays, notice))!.id)).toEqual({
      outcome: 'not_needed',
      sent: [],
    });
  });

  it('waits for its day and for 8 in the morning in Lagos', async () => {
    const [today, tomorrow] = [
      await approved({ sendOn: day(0) }),
      await approved({ sendOn: day(1) }),
    ];
    await sendDueNotices(db, at('07:59'));
    expect((await rowOf(today)).status).toBe('scheduled');
    await sendDueNotices(db, at('08:00'));
    expect((await rowOf(today)).status).toBe('sent');
    expect((await rowOf(tomorrow)).status).toBe('scheduled');
    // Even a worker with a wrong clock cannot send it early.
    const early = await sendDueNotices(db, new Date(at('09:00').getTime() + 86_400_000));
    expect(early).toMatchObject({ sent: 0, failed: expect.any(Number) });
    expect(early.failed).toBeGreaterThan(0);
    expect((await rowOf(tomorrow)).status).toBe('scheduled');
    expect(await messagesOf(tomorrow)).toEqual([]);
    await cancelNotice(db, secretary, { notice: tomorrow, reason });
  });

  it('is sent once by two workers, and a stop halfway leaves nothing behind', async () => {
    const notice = await approved();
    await owner.query(`create function test_stop() returns trigger language plpgsql as $$
      begin if new.recipient_user_id = '${ada.userId}' then raise exception 'cut off'; end if; return new; end $$`);
    await owner.query(
      `create trigger test_stop before insert on notification for each row execute function test_stop()`,
    );
    try {
      expect(await sendDueNotices(db)).toMatchObject({ sent: 0, failed: 1, people: 0 });
    } finally {
      await owner.query('drop trigger test_stop on notification');
      await owner.query('drop function test_stop()');
    }
    expect(await rowOf(notice)).toMatchObject({ status: 'scheduled', sentCount: null });
    expect(await messagesOf(notice)).toEqual([]);
    const both = await Promise.all([sendDueNotices(db), sendDueNotices(db)]);
    expect(both.map((one) => one.sent).sort()).toEqual([0, 1]);
    expect(both.map((one) => one.failed)).toEqual([0, 0]);
    expect(await messagesOf(notice)).toHaveLength((await rowOf(notice)).sentCount!);
  });

  it('can be cancelled until it goes out, and never both', async () => {
    const notice = await approved();
    const [cancelled] = await Promise.all([
      codeOf(cancelNotice(db, president, { notice, reason })),
      sendDueNotices(db),
    ]);
    const row = await rowOf(notice);
    expect(row.status).toBe(cancelled === 'ok' ? 'cancelled' : 'sent');
    expect(await messagesOf(notice)).toHaveLength(row.sentCount ?? 0);

    const second = await approved();
    await cancelNotice(db, director, { notice: second, reason });
    await sendDueNotices(db);
    expect(await rowOf(second)).toMatchObject({ status: 'cancelled', cancelReason: reason });
    expect(await messagesOf(second)).toEqual([]);
    expect(await codeOf(cancelNotice(db, director, { notice: second, reason }))).toBe('not_open');
    const third = await approved();
    await sendDueNotices(db);
    expect(await codeOf(cancelNotice(db, director, { notice: third, reason }))).toBe('not_open');
    expect(
      await refusalOf((tx) =>
        tx
          .update(memberNotice)
          .set({ status: 'cancelled', cancelledBy: president.userId, cancelReason: reason })
          .where(eq(memberNotice.id, third)),
      ),
    ).not.toBe('accepted');
  });

  it('only rehearses where sending is off, and does nothing while closed', async () => {
    settings.current.NOTICES_MODE = 'preview';
    const notice = await approved();
    expect(await sendDueNotices(db)).toMatchObject({ rehearsed: 1, sent: 0, people: 0 });
    const row = await rowOf(notice);
    expect(row.status).toBe('rehearsed');
    expect(row.sentCount).toBe(row.expectedCount);
    expect(await messagesOf(notice)).toEqual([]);

    const waits = await approved();
    settings.current.NOTICES_MODE = 'closed';
    expect(await sendDueNotices(db)).toMatchObject({ rehearsed: 0, sent: 0 });
    expect(await codeOf(write())).toBe('closed');
    expect(await codeOf(listNotices(db, support))).toBe('closed');
    expect(await codeOf(answer(waits))).toBe('closed');
    expect(await countNoticesToDecide(db, president)).toBe(0);
    // Stopping one is always possible.
    expect(await codeOf(cancelNotice(db, president, { notice: waits, reason }))).toBe('ok');
  });

  it('stops emails that still wait when notices are closed', async () => {
    const notice = await approved();
    await sendDueNotices(db);
    const { id } = (await messageTo(ada, notice))!;
    settings.current.NOTICES_MODE = 'closed';
    expect((await email(id)).outcome).toBe('not_needed');
  });

  it('reminds once, and only those who have not opened it', async () => {
    const [reads, forgets, leaves] = [await reader(), await reader(), await reader()];
    const notice = await approved({ remindOn: day(5) });
    await sendDueNotices(db);
    const opened = await openOwnNotice(db, reads, (await messageTo(reads, notice))!.id);
    expect(opened).toMatchObject({ title: 'Invented notice' });
    await move(leaves.memberId, 'suspended');
    expect((await sendDueNotices(db, at('09:00'))).reminded).toBe(0);
    await backdate(
      notice,
      `remind_on = (now() at time zone 'Africa/Lagos')::date, settled_at = now() - interval '5 days'`,
    );
    expect((await sendDueNotices(db, at('07:59'))).reminded).toBe(0);
    await Promise.all([sendDueNotices(db, at('09:00')), sendDueNotices(db, at('09:00'))]);
    const row = await rowOf(notice);
    const reminders = await messagesOf(notice, 'notice.reminder');
    expect(reminders).toHaveLength(row.reminderCount!);
    const ids = reminders.map((one) => one.recipientUserId);
    expect(ids).toContain(forgets.userId);
    expect(ids).toContain(ada.userId);
    for (const other of [reads, leaves]) expect(ids).not.toContain(other.userId);
    expect((await sendDueNotices(db, at('10:00'))).reminded).toBe(0);
    // Opened after the reminder was queued.
    await openOwnNotice(db, forgets, (await messageTo(forgets, notice))!.id);
    expect((await email((await messageTo(forgets, notice, 'notice.reminder'))!.id)).outcome).toBe(
      'not_needed',
    );
    expect((await email((await messageTo(ada, notice, 'notice.reminder'))!.id)).outcome).toBe(
      'sent',
    );
    // A reminder is an email only: the notice itself is already in the list.
    expect(reminders.every((one) => !one.inPortal)).toBe(true);
  });

  it('sends no reminder that is more than two days late', async () => {
    const notice = await approved({ remindOn: day(5) });
    await sendDueNotices(db);
    await backdate(notice, `remind_on = current_date - 4, settled_at = now() - interval '9 days'`);
    await sendDueNotices(db, at('12:00'));
    expect((await rowOf(notice)).remindedAt).toBeNull();
  });

  it('is read by the person who got it and nobody else', async () => {
    const outsider = await reader('lapsed');
    const notice = await approved();
    await sendDueNotices(db);
    const { id } = (await messageTo(ada, notice))!;
    for (const actor of [outsider, support, president])
      expect(await openOwnNotice(db, actor, id)).toBeNull();
    expect((await messageTo(ada, notice))!.readAt).toBeNull();
    expect(await openOwnNotice(db, ada, 'x')).toBeNull();
    expect(await openOwnNotice(db, ada, id)).toMatchObject({ body: (await rowOf(notice)).body });
    expect((await messageTo(ada, notice))!.readAt).not.toBeNull();
    const view = (await getNotice(db, support, notice))!;
    expect(view.delivery!.read).toBe(1);
    // Staff see how many, never who.
    expect(JSON.stringify(view)).not.toContain(ada.userId);
  });

  it('cannot start an approval for nobody', async () => {
    await expect(
      db.transaction(async (tx) => {
        const inside = tx as unknown as Database;
        await tx.update(user).set({ emailVerified: false });
        const notice = await saveNotice(inside, support, words());
        const [{ updatedAt }] = (await tx
          .select()
          .from(memberNotice)
          .where(eq(memberNotice.id, notice))) as [typeof memberNotice.$inferSelect];
        await submitNotice(inside, support, { notice, base: updatedAt.getTime(), reason });
      }),
    ).rejects.toMatchObject({ code: 'nobody' });
  });
});

describe('resources for members (MEM-19)', () => {
  const page = (more: object = {}) => ({
    title: `Invented page ${randomUUID().slice(0, 8)}`,
    description: 'Invented words about it',
    url: 'https://example.test/page',
    reason,
    ...more,
  });
  const decide = (actor: Actor, resource: string, decision = 'approved') =>
    decideResource(db, actor, { resource, decision, reason });
  const seenBy = async (actor: Actor) =>
    (await listMemberResources(db, actor))?.map((one) => one.id) ?? null;

  it('are seen by current members only after somebody else approved them', async () => {
    const [noTerm, lapsed, pending, suspended] = [
      await reader('active', 'confirmed', false),
      await reader('lapsed'),
      await reader('pending'),
      await reader('suspended'),
    ];
    const id = await addResource(db, support, page());
    expect(await seenBy(ada)).not.toContain(id);
    expect(await codeOf(decide(president, id))).toBe('other_office');
    await decide(director, id);
    expect(await seenBy(ada)).toContain(id);
    for (const other of [noTerm, lapsed, pending, suspended, board, support])
      expect(await seenBy(other)).toBeNull();
    expect(await codeOf(decide(director, id))).toBe('not_open');
    await removeResource(db, director, { resource: id, reason });
    expect(await seenBy(ada)).not.toContain(id);
    expect(await codeOf(removeResource(db, director, { resource: id, reason }))).toBe('not_open');
    expect((await listResources(db, support)).find((one) => one.id === id)!.status).toBe('removed');
    expect((await eventsOf(id)).map((event) => event.action)).toEqual([
      'resource.added',
      'resource.approved',
      'resource.removed',
    ]);
  });

  it('of the Membership Director need the President or the Secretary', async () => {
    const id = await addResource(db, director, page());
    expect(await codeOf(decide(director, id))).toBe('own_work');
    const { approvalRequestId } = (
      await db.select().from(memberResource).where(eq(memberResource.id, id))
    )[0]!;
    expect(
      await refusalOf((tx) =>
        tx.update(memberResource).set({ publishedAt: new Date() }).where(eq(memberResource.id, id)),
      ),
    ).not.toBe('accepted');
    const counts = [
      await countResourcesToDecide(db, director),
      await countResourcesToDecide(db, secretary),
    ];
    await decide(secretary, id);
    expect([
      await countResourcesToDecide(db, director),
      await countResourcesToDecide(db, secretary),
    ]).toEqual([counts[0], counts[1]! - 1]);
    expect(
      await db.$count(approvalDecision, eq(approvalDecision.requestId, approvalRequestId)),
    ).toBe(1);
    const theirs = await addResource(db, support, page());
    const { approvalRequestId: request } = (
      await db.select().from(memberResource).where(eq(memberResource.id, theirs))
    )[0]!;
    expect(
      await refusalOf((tx) =>
        tx.insert(approvalDecision).values({
          requestId: request,
          decidedBy: president.userId,
          actingRole: 'president',
          decision: 'approved',
          reason,
        }),
      ),
    ).toMatch(/does not decide about this resource/);
    // Taken back by the person who added it, and by nobody else.
    expect(await codeOf(removeResource(db, director, { resource: theirs, reason }))).toBe(
      'other_office',
    );
    await removeResource(db, support, { resource: theirs, reason });
    expect(await codeOf(decide(director, theirs))).toBe('not_open');
  });

  it('open only to the offices for them', async () => {
    const writers: Role[] = ['membership_director', 'membership_support'];
    const deciders: Role[] = ['membership_director', 'president', 'secretary'];
    for (const role of [...roles, null]) {
      const actor = actorWith(role ? [role] : [], { userId: board.userId });
      const says = (allowed: boolean, word = 'invalid_input') => (allowed ? word : 'not_allowed');
      const writes = Boolean(role && writers.includes(role));
      const decides = Boolean(role && deciders.includes(role));
      expect(await codeOf(addResource(db, actor, {})), `${role} add`).toBe(says(writes));
      expect(await codeOf(decideResource(db, actor, {})), `${role} decide`).toBe(says(decides));
      expect(await codeOf(removeResource(db, actor, {})), `${role} remove`).toBe(
        says(writes || decides),
      );
      expect(await codeOf(listResources(db, actor)), `${role} list`).toBe(
        says(writes || decides, 'ok'),
      );
    }
    settings.current.RESOURCES_MODE = 'closed';
    expect(await codeOf(addResource(db, support, page()))).toBe('closed');
    expect(await seenBy(ada)).toBeNull();
    expect(await countResourcesToDecide(db, director)).toBe(0);
  });

  it('take only a safe web address or one checked PDF', async () => {
    for (const url of [
      'http://example.test/',
      'javascript:alert(1)',
      'https://localhost/',
      'https://user:secret@example.test/',
      'https://10.0.0.1/',
      'data:text/html,x',
      '',
    ])
      expect(await codeOf(addResource(db, support, page({ url }))), url).toBe('invalid_input');
    const file = await newFile(support.userId, 'clean', 'member_resource');
    expect(await codeOf(addResource(db, support, page({ file })))).toBe('invalid_input'); // Both.
    const wrong = [
      await newFile(director.userId, 'clean', 'member_resource'),
      await newFile(support.userId, 'rejected', 'member_resource'),
      await newFile(support.userId, 'clean', 'credential'),
    ];
    for (const one of wrong)
      expect(await codeOf(addResource(db, support, page({ url: '', file: one })))).toBe(
        'invalid_input',
      );
    const slow = await newFile(support.userId, 'pending', 'member_resource');
    const waits = await addResource(db, support, page({ url: '', file: slow }));
    expect(await codeOf(decide(director, waits))).toBe('file_not_ready');
    expect(await codeOf(decide(director, waits, 'returned'))).toBe('ok');
  });

  it('close the document together with the entry', async () => {
    const [lapsed, visitor] = [await reader('lapsed'), actorWith([])];
    const file = await newFile(support.userId, 'clean', 'member_resource');
    const id = await addResource(db, support, page({ url: '', file }));
    const opens = async (actor: Actor) => (await decideFile(db, actor, file)).decision;
    expect(await opens(ada)).not.toBe('allowed');
    expect(await opens(director)).toBe('allowed');
    await decide(director, id);
    expect(await opens(ada)).toBe('allowed');
    for (const actor of [lapsed, visitor, board]) expect(await opens(actor)).not.toBe('allowed');
    settings.current.RESOURCES_MODE = 'closed';
    expect(await opens(ada)).not.toBe('allowed');
    settings.current.RESOURCES_MODE = 'open';
    await removeResource(db, support, { resource: id, reason });
    expect(await opens(ada)).not.toBe('allowed');
    expect(await opens(support)).toBe('allowed');
    // One document belongs to one entry.
    expect(await codeOf(addResource(db, support, page({ url: '', file })))).toBe('invalid_input');
  });
});

describe('governance totals for the Board', () => {
  it('equal a count by hand, and are closed with their part', async () => {
    settings.current = { MINUTES_MODE: 'open', HANDOVER_MODE: 'open' };
    const undo = new Error('undo');
    await expect(
      db.transaction(async (tx) => {
        const inside = tx as unknown as Database;
        const before = await getGovernanceTotals(inside, board);
        const ask = async (withdrawn = false) => {
          const [request] = await tx
            .insert(approvalRequest)
            .values({
              kind: 'role_handover',
              requiredApprovals: 1,
              requestedBy: secretary.userId,
              reason,
            })
            .returning();
          const [office] = await tx
            .insert(roleAssignment)
            .values({
              userId: (await person()).userId,
              role: 'education_team',
              grantReason: 'test',
            })
            .returning();
          const [row] = await tx
            .insert(roleHandover)
            .values({
              kind: 'handover',
              approvalRequestId: request!.id,
              requestedAs: 'secretary',
              role: 'education_team',
              outgoingUserId: office!.userId,
              outgoingAssignmentId: office!.id,
              incomingName: 'Incoming Example',
              incomingEmail: `${randomUUID()}@example.test`,
              effectiveAt: new Date(`${day(5)}T00:00:00+01:00`),
              evidence: 'SAMPLE minute 12',
            })
            .returning();
          if (withdrawn)
            await tx
              .update(approvalRequest)
              .set({ withdrawnAt: new Date() })
              .where(eq(approvalRequest.id, request!.id));
          return { request: request!.id, handover: row!.id };
        };
        await ask();
        await ask();
        await ask(true);
        const { request } = await ask();
        await tx.insert(approvalDecision).values({
          requestId: request,
          decidedBy: president.userId,
          actingRole: 'president',
          decision: 'approved',
          reason,
        });

        // One open and late, one in progress with time left, one replaced by a finished version.
        const [meeting] = await tx
          .insert(minutes)
          .values({
            reference: `T-${randomUUID().slice(0, 8)}`,
            meetingTitle: 'Invented meeting',
            meetingOn: '2026-01-05',
            createdBy: secretary.userId,
          })
          .returning();
        const file = await tx.execute<{ id: string }>(
          sql`insert into stored_file (kind, storage_key, original_name, content_type, byte_size, sha256, uploaded_by, scan_status, checked_at, released_type, released_size, released_sha256)
            values ('minutes', ${`files/test/${randomUUID()}`}, 'minutes.pdf', 'application/pdf', 1, ${'0'.repeat(64)}, ${secretary.userId}, 'clean', now(), 'application/pdf', 1, ${'0'.repeat(64)}) returning id`,
        );
        const [asked] = await tx
          .insert(approvalRequest)
          .values({
            kind: 'minutes',
            requiredApprovals: 1,
            requestedBy: secretary.userId,
            reason,
          })
          .returning();
        const [version] = await tx
          .insert(minutesVersion)
          .values({
            minutesId: meeting!.id,
            version: 1,
            meetingTitle: 'Invented meeting',
            meetingOn: '2026-01-05',
            ownerId: secretary.userId,
            audience: 'officers',
            fileId: file.rows[0]!.id,
            draftedBy: secretary.userId,
          })
          .returning();
        await tx
          .update(minutesVersion)
          .set({ approvalRequestId: asked!.id })
          .where(eq(minutesVersion.id, version!.id));
        await tx.insert(approvalDecision).values({
          requestId: asked!.id,
          decidedBy: president.userId,
          actingRole: 'president',
          decision: 'approved',
          reason,
        });
        await tx
          .update(minutesVersion)
          .set({ approvedAt: new Date() })
          .where(eq(minutesVersion.id, version!.id));
        const record = async (values: Partial<typeof decisionTable.$inferInsert>) =>
          (
            await tx
              .insert(decisionTable)
              .values({
                reference: `T-${randomUUID().slice(0, 8)}`,
                version: 1,
                summary: 'Invented decision',
                decidedOn: '2026-01-05',
                minutesVersionId: version!.id,
                recordedBy: secretary.userId,
                status: 'open',
                ...values,
              })
              .returning()
          )[0]!;
        await record({ dueOn: day(-1) });
        await record({ status: 'in_progress', dueOn: day(0) });
        const old = await record({ dueOn: day(-9) });
        await record({
          reference: old.reference,
          version: 2,
          supersedesId: old.id,
          status: 'done',
          changeNote: 'Finished',
          dueOn: day(-9),
        });

        const now = await getGovernanceTotals(inside, board);
        expect(now.handovers!.waiting - before.handovers!.waiting).toBe(2);
        expect(now.handovers!.scheduled - before.handovers!.scheduled).toBe(1);
        expect(now.decisions!.open - before.decisions!.open).toBe(2);
        expect(now.decisions!.overdue - before.decisions!.overdue).toBe(1);
        // Numbers and nothing else.
        expect(
          Object.values(now).flatMap((part) => Object.values(part!).map((value) => typeof value)),
        ).toEqual(['number', 'number', 'number', 'number']);
        throw undo;
      }),
    ).rejects.toBe(undo);
    settings.current = { MINUTES_MODE: 'closed', HANDOVER_MODE: 'closed' };
    expect(await getGovernanceTotals(db, board)).toEqual({ handovers: null, decisions: null });
    expect(await codeOf(getGovernanceTotals(db, support))).toBe('not_allowed');
  });
});
