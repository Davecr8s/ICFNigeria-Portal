import { and, desc, eq, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  member,
  memberNotice,
  noticeAudiences,
  notification,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { decide, type Actor } from '@/platform/permissions/policy';
import { NoticeError } from './errors';
import { askApproval, authorise, confirmed, parse, reason, tellOffices, today } from './shared';
import { mostShown } from '@/platform/limits';

/** preview does every step except sending. */
export const noticesMode = () => getEnv().NOTICES_MODE;
export type NoticeAudience = (typeof noticeAudiences)[number];
type Notice = typeof memberNotice.$inferSelect;
export type NoticeStatus = Notice['status'];

const approvers = ['president', 'secretary'] as const;
/** The latest that a reminder may follow a notice. */
const reminderDays = 60;
/** A notice stops by itself when it would reach over a tenth more people than were approved. */
const tooMany = (found: number, expected: number) => found * 10 > expected * 11;

function mustBeOpen() {
  if (noticesMode() === 'closed') throw new NoticeError('closed');
}

/** The members of an audience. A record that was joined to another one is not a person of its own. */
const inAudience = (audience: readonly NoticeAudience[]) =>
  and(
    inArray(member.chapterStatus, [...audience]),
    sql`not exists (select 1 from member_merge j where j.duplicate_member_id = ${member.id})`,
  )!;

/** Who would get it now, and why others would not. */
async function countAudience(db: Executor, audience: readonly NoticeAudience[]) {
  const [row] = await db
    .select({
      people: sql<number>`count(*)::int`,
      noAccount: sql<number>`count(*) filter (where ${user.id} is null)::int`,
      unconfirmed: sql<number>`count(*) filter (where not ${user.emailVerified})::int`,
      reached: sql<number>`count(*) filter (where ${user.emailVerified})::int`,
    })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .where(inAudience(audience));
  return row!;
}
export type AudienceCount = Awaited<ReturnType<typeof countAudience>>;

const note = (
  db: Executor,
  actorId: string | null,
  id: string,
  what: string,
  more: { reason?: string; metadata?: Record<string, string | number | null> } = {},
) =>
  recordAudit(db, {
    actorId,
    action: `notice.${what}`,
    targetType: 'member_notice',
    targetId: id,
    ...more,
  });

async function lock(tx: Transaction, id: string): Promise<Notice> {
  const [row] = await tx.select().from(memberNotice).where(eq(memberNotice.id, id)).for('update');
  if (!row) throw new NoticeError('not_found');
  return row;
}

const emptyDay = z.union([z.literal('').transform(() => null), z.iso.date()]);
const words = z.object({
  title: z.string().trim().min(3).max(120),
  body: z
    .string()
    .transform((text) => text.replaceAll('\r\n', '\n').trim())
    .pipe(z.string().min(10).max(4000)),
  audience: z
    .array(z.enum(noticeAudiences))
    .min(1)
    .transform((chosen) => noticeAudiences.filter((one) => chosen.includes(one))),
  sendOn: emptyDay,
  remindOn: emptyDay,
});

function checkDays({ sendOn, remindOn }: { sendOn: string | null; remindOn: string | null }) {
  const first = sendOn ?? today();
  const last = new Date(Date.parse(first) + reminderDays * 86_400_000).toISOString().slice(0, 10);
  if (first < today() || (remindOn && (remindOn <= first || remindOn > last)))
    throw new NoticeError('wrong_day');
}

/** Writes a new draft, or changes one. `base` is when the writer last saw it change. */
export async function saveNotice(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'notice:draft');
  mustBeOpen();
  const data = parse(
    words.extend({ notice: z.uuid().optional(), base: z.coerce.number().optional() }),
    input,
  );
  checkDays(data);
  const { notice, base, ...content } = data;
  return db.transaction(async (tx) => {
    if (!notice) {
      const [made] = await tx
        .insert(memberNotice)
        .values({ ...content, draftedBy: actor.userId, editors: [actor.userId] })
        .returning({ id: memberNotice.id });
      await note(tx, actor.userId, made!.id, 'drafted');
      return made!.id;
    }
    const row = await lock(tx, notice);
    if (row.status !== 'draft') throw new NoticeError('not_open');
    if (row.updatedAt.getTime() !== base) throw new NoticeError('changed');
    await tx
      .update(memberNotice)
      .set({
        ...content,
        editors: [...new Set([...row.editors, actor.userId])],
        updatedAt: new Date(),
      })
      .where(eq(memberNotice.id, notice));
    await note(tx, actor.userId, notice, 'changed');
    return notice;
  });
}

/** Freezes the words and asks the President or the Secretary. */
export async function submitNotice(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'notice:draft');
  mustBeOpen();
  const data = parse(z.object({ notice: z.uuid(), base: z.coerce.number(), reason }), input);
  await db.transaction(async (tx) => {
    // One at a time, so that two copies of the same words cannot pass together.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('member_notice', 0))`);
    const row = await lock(tx, data.notice);
    if (row.status !== 'draft') throw new NoticeError('not_open');
    if (row.updatedAt.getTime() !== data.base) throw new NoticeError('changed');
    checkDays(row);
    const [twin] = await tx
      .select({ id: memberNotice.id })
      .from(memberNotice)
      .where(
        and(
          ne(memberNotice.id, row.id),
          sql`lower(btrim(${memberNotice.body})) = lower(btrim(${row.body}))`,
          or(
            inArray(memberNotice.status, ['waiting', 'scheduled']),
            and(
              eq(memberNotice.status, 'sent'),
              sql`${memberNotice.settledAt} > now() - interval '30 days'`,
            ),
          ),
        ),
      )
      .limit(1);
    if (twin) throw new NoticeError('same_words');
    const { reached } = await countAudience(tx, row.audience);
    if (reached === 0) throw new NoticeError('nobody');
    const editors = [...new Set([...row.editors, actor.userId])];
    // Whoever sends it for approval worked on it too.
    if (editors.length > row.editors.length)
      await tx.update(memberNotice).set({ editors }).where(eq(memberNotice.id, row.id));
    const approvalRequestId = await askApproval(tx, actor, 'member_notice', data.reason);
    await tx
      .update(memberNotice)
      .set({
        status: 'waiting',
        approvalRequestId,
        expectedCount: reached,
        stoppedCount: null,
        updatedAt: new Date(),
      })
      .where(eq(memberNotice.id, row.id));
    await note(tx, actor.userId, row.id, 'sent_for_approval', {
      reason: data.reason,
      metadata: { people: reached, audience: row.audience.join(' ') },
    });
    await tellOffices(tx, approvers, editors, {
      kind: 'notice.request_waiting',
      about: ['member_notice', row.id],
      key: approvalRequestId,
    });
  });
}

/** Somebody who did not work on it. The approval covers these words, this audience and about this many people. */
export async function decideNotice(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'notice:approve');
  confirmed(actor);
  mustBeOpen();
  const data = parse(
    z.object({
      notice: z.uuid(),
      request: z.uuid(),
      decision: z.enum(['approved', 'returned']),
      reason,
    }),
    input,
  );
  await db.transaction(async (tx) => {
    const row = await lock(tx, data.notice);
    if (row.status !== 'waiting' || row.approvalRequestId !== data.request)
      throw new NoticeError('not_open');
    if (row.editors.includes(actor.userId)) throw new NoticeError('own_work');
    const { reached } = await countAudience(tx, row.audience);
    if (data.decision === 'approved' && tooMany(reached, row.expectedCount!))
      throw new NoticeError('grown');
    await tx.insert(approvalDecision).values({
      requestId: data.request,
      decidedBy: actor.userId,
      actingRole: approvers.find((role) => actor.roles.includes(role))!,
      decision: data.decision,
      reason: data.reason,
    });
    await tx
      .update(memberNotice)
      .set({
        status: data.decision === 'approved' ? 'scheduled' : 'draft',
        updatedAt: new Date(),
      })
      .where(eq(memberNotice.id, row.id));
    await note(tx, actor.userId, row.id, data.decision, {
      reason: data.reason,
      metadata: { people: reached },
    });
    await tellWriters(tx, row, 'decided', actor.userId);
  });
}

async function tellWriters(tx: Transaction, row: Notice, what: string, except?: string) {
  for (const to of row.editors)
    if (to !== except)
      await queueMessage(tx, {
        kind: 'notice.settled',
        to,
        about: ['member_notice', row.id],
        key: `${row.approvalRequestId}:${what}`,
      });
}

/** Takes a request back, so that the words can be changed. */
export async function withdrawNotice(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'notice:draft');
  mustBeOpen();
  const { notice } = parse(z.object({ notice: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const row = await lock(tx, notice);
    if (row.status !== 'waiting') throw new NoticeError('not_open');
    await tx
      .update(approvalRequest)
      .set({ withdrawnAt: new Date() })
      .where(eq(approvalRequest.id, row.approvalRequestId!));
    await tx
      .update(memberNotice)
      .set({ status: 'draft', updatedAt: new Date() })
      .where(eq(memberNotice.id, notice));
    await note(tx, actor.userId, notice, 'withdrawn');
  });
}

/** Ends a draft, or an approved notice that has not gone out. It waits for a sending that has begun, and is then too late. */
export async function cancelNotice(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'notice:draft', 'notice:approve');
  // Also possible while notices are closed: stopping one is always safe.
  const data = parse(z.object({ notice: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    const row = await lock(tx, data.notice);
    if (row.status !== 'draft' && row.status !== 'scheduled') throw new NoticeError('not_open');
    await tx
      .update(memberNotice)
      .set({
        status: 'cancelled',
        settledAt: new Date(),
        cancelledBy: actor.userId,
        cancelReason: data.reason,
        updatedAt: new Date(),
      })
      .where(eq(memberNotice.id, row.id));
    await note(tx, actor.userId, row.id, 'cancelled', { reason: data.reason });
  });
}

/** On a chosen day nothing goes out before 8 in the morning in Lagos. */
const morningHour = 8;

/**
 * For the worker. Each notice is one transaction that also makes every message, so a stop halfway leaves nothing behind
 * and a second worker finds it done. The people are looked up now, not at the approval.
 */
export async function sendDueNotices(db: Database, at = new Date()) {
  const lagos = new Date(at.getTime() + 3_600_000);
  const day = sql`${lagos.toISOString().slice(0, 10)}::date`;
  const morning = sql`${lagos.getUTCHours()}::int >= ${morningHour}::int`;
  const done = { sent: 0, rehearsed: 0, stopped: 0, reminded: 0, people: 0, failed: 0 };
  const mode = noticesMode();
  if (mode === 'closed') return done;
  const each = async (which: SQL, work: (tx: Transaction, row: Notice) => Promise<void>) => {
    const found = await db
      .select({ id: memberNotice.id })
      .from(memberNotice)
      .where(which)
      .limit(20);
    for (const { id } of found)
      try {
        await db.transaction(async (tx) => {
          const [row] = await tx
            .select()
            .from(memberNotice)
            .where(and(eq(memberNotice.id, id), which))
            .for('update');
          if (row) await work(tx, row);
        });
      } catch {
        // One that fails is tried again on the next round and does not hold back the others.
        done.failed += 1;
      }
  };

  const due = and(
    eq(memberNotice.status, 'scheduled'),
    or(isNull(memberNotice.sendOn), and(sql`${memberNotice.sendOn} <= ${day}`, morning)),
  )!;
  await each(due, async (tx, row) => {
    const { people, reached } = await countAudience(tx, row.audience);
    if (tooMany(reached, row.expectedCount!)) {
      await tx
        .update(memberNotice)
        .set({ status: 'draft', stoppedCount: reached, updatedAt: new Date() })
        .where(eq(memberNotice.id, row.id));
      await note(tx, null, row.id, 'stopped', {
        metadata: { approved: row.expectedCount, people: reached },
      });
      await tellWriters(tx, row, 'stopped');
      done.stopped += 1;
      return;
    }
    const status = mode === 'open' ? 'sent' : 'rehearsed';
    // Before the messages: the database refuses a message about a notice that is not on its way.
    const settle = (sentCount: number) =>
      tx
        .update(memberNotice)
        .set({
          status,
          settledAt: new Date(),
          sentCount,
          leftOutCount: people - sentCount,
          updatedAt: new Date(),
        })
        .where(eq(memberNotice.id, row.id));
    await settle(reached);
    if (status === 'sent') {
      const readers = await tx
        .select({ id: user.id })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(and(inAudience(row.audience), eq(user.emailVerified, true)))
        .orderBy(user.id);
      let made = 0;
      for (const { id: to } of readers)
        if (
          await queueMessage(tx, {
            kind: 'notice.published',
            to,
            about: ['member_notice', row.id],
            key: row.id,
          })
        )
          made += 1;
      // Somebody joined or left between the two questions. Nothing was saved, so the next round starts again.
      if (made !== reached) throw new Error('the audience changed while the notice was sent');
      done.people += made;
    }
    await note(tx, null, row.id, status, {
      metadata: { people: reached, leftOut: people - reached },
    });
    done[status] += 1;
  });

  if (mode !== 'open') return done;
  await each(
    and(
      eq(memberNotice.status, 'sent'),
      isNull(memberNotice.remindedAt),
      // After an outage it is at most two days late. If the notice itself went out later than planned, there is none.
      sql`${memberNotice.remindOn} between ${day} - 2 and ${day}`,
      sql`${memberNotice.remindOn} > (${memberNotice.settledAt} at time zone 'Africa/Lagos')::date`,
      morning,
    )!,
    async (tx, row) => {
      const unread = await tx
        .select({ id: user.id })
        .from(notification)
        .innerJoin(user, eq(user.id, notification.recipientUserId))
        .innerJoin(member, eq(member.userId, user.id))
        .where(
          and(
            eq(notification.kind, 'notice.published'),
            eq(notification.targetId, row.id),
            isNull(notification.readAt),
            inAudience(row.audience),
            eq(user.emailVerified, true),
          ),
        );
      let made = 0;
      for (const { id: to } of unread)
        if (
          await queueMessage(tx, {
            kind: 'notice.reminder',
            to,
            about: ['member_notice', row.id],
            key: row.id,
          })
        )
          made += 1;
      await tx
        .update(memberNotice)
        .set({ remindedAt: new Date(), reminderCount: made })
        .where(eq(memberNotice.id, row.id));
      await note(tx, null, row.id, 'reminded', { metadata: { people: made } });
      done.reminded += made;
    },
  );
  return done;
}

/** Asked just before each email: is this person still in the audience, and for a reminder, is it still unread? */
export async function noticeStillNeeded(
  db: Database,
  { id, kind, userId }: { id: string; kind: string; userId: string | null },
): Promise<boolean> {
  if (noticesMode() !== 'open' || !userId) return false;
  const [row] = await db
    .select({ readAt: notification.readAt })
    .from(memberNotice)
    .innerJoin(
      notification,
      and(
        eq(notification.kind, 'notice.published'),
        eq(notification.targetId, sql`${memberNotice.id}::text`),
        eq(notification.recipientUserId, userId),
      ),
    )
    .innerJoin(member, eq(member.userId, userId))
    .where(
      and(
        eq(memberNotice.id, id),
        eq(memberNotice.status, 'sent'),
        sql`${member.chapterStatus} = any (${memberNotice.audience})`,
      ),
    );
  return Boolean(row) && (kind !== 'notice.reminder' || row!.readAt === null);
}

/** For whoever got it. Opening it counts as reading it. Null for everyone else, and once the membership has ended. */
export async function openOwnNotice(db: Database, actor: Actor, message: unknown) {
  const id = z.uuid().safeParse(message);
  if (!id.success) return null;
  const [row] = await db
    .select({
      id: notification.id,
      title: memberNotice.title,
      body: memberNotice.body,
      sentAt: notification.createdAt,
      readAt: notification.readAt,
    })
    .from(notification)
    .innerJoin(memberNotice, eq(sql`${memberNotice.id}::text`, notification.targetId))
    .innerJoin(member, eq(member.userId, notification.recipientUserId))
    .where(
      and(
        eq(notification.id, id.data),
        eq(notification.kind, 'notice.published'),
        eq(notification.recipientUserId, actor.userId),
        inArray(member.chapterStatus, [...noticeAudiences]),
      ),
    );
  if (!row) return null;
  if (!row.readAt)
    await db
      .update(notification)
      .set({ readAt: new Date() })
      .where(and(eq(notification.id, row.id), isNull(notification.readAt)));
  return row;
}

export async function listNotices(db: Database, actor: Actor) {
  authorise(actor, 'notice:view');
  mustBeOpen();
  return db
    .select({
      id: memberNotice.id,
      title: memberNotice.title,
      status: memberNotice.status,
      audience: memberNotice.audience,
      sendOn: memberNotice.sendOn,
      settledAt: memberNotice.settledAt,
      people: sql<
        number | null
      >`coalesce(${memberNotice.sentCount}, ${memberNotice.expectedCount})`,
    })
    .from(memberNotice)
    .orderBy(desc(memberNotice.createdAt), memberNotice.id)
    .limit(mostShown);
}

/** One notice with what a writer or approver needs. Numbers only: never who got it or read it. */
export async function getNotice(db: Database, actor: Actor, id: unknown) {
  authorise(actor, 'notice:view');
  mustBeOpen();
  const known = z.uuid().safeParse(id);
  if (!known.success) return null;
  const [row] = await db.select().from(memberNotice).where(eq(memberNotice.id, known.data));
  if (!row) return null;
  const [asked] = row.approvalRequestId
    ? await db
        .select({
          reason: approvalRequest.reason,
          at: approvalRequest.createdAt,
          withdrawn: approvalRequest.withdrawnAt,
          decision: approvalDecision.decision,
          office: approvalDecision.actingRole,
          answer: approvalDecision.reason,
          decidedAt: approvalDecision.decidedAt,
          askedBy: sql<string>`(select name from "user" where id = ${approvalRequest.requestedBy})`,
          decidedBy: sql<
            string | null
          >`(select name from "user" where id = ${approvalDecision.decidedBy})`,
        })
        .from(approvalRequest)
        .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
        .where(eq(approvalRequest.id, row.approvalRequestId))
    : [];
  const writers = await db
    .select({ name: user.name })
    .from(user)
    .where(inArray(user.id, row.editors))
    .orderBy(user.name);
  const settled = ['sent', 'rehearsed', 'cancelled'].includes(row.status);
  const [delivery] =
    row.status === 'sent'
      ? await db
          .select({
            read: sql<number>`count(*) filter (where ${notification.readAt} is not null)::int`,
            emailed: sql<number>`count(*) filter (where ${notification.status} = 'sent')::int`,
            waiting: sql<number>`count(*) filter (where ${notification.status} in ('queued', 'sending', 'held'))::int`,
            failed: sql<number>`count(*) filter (where ${notification.status} = 'failed')::int`,
            dropped: sql<number>`count(*) filter (where ${notification.status} = 'cancelled')::int`,
          })
          .from(notification)
          .where(and(eq(notification.kind, 'notice.published'), eq(notification.targetId, row.id)))
      : [];
  const mine = row.editors.includes(actor.userId);
  const mayDraft = decide(actor, 'notice:draft') === 'allowed';
  const mayApprove = decide(actor, 'notice:approve') === 'allowed';
  return {
    ...row,
    base: row.updatedAt.getTime(),
    asked,
    writers: writers.map(({ name }) => name),
    now: settled ? null : await countAudience(db, row.audience),
    delivery,
    grown:
      row.status === 'waiting' &&
      tooMany((await countAudience(db, row.audience)).reached, row.expectedCount!),
    canEdit: mayDraft && row.status === 'draft',
    canWithdraw: mayDraft && row.status === 'waiting',
    canDecide: mayApprove && !mine && row.status === 'waiting',
    canCancel: (mayDraft || mayApprove) && (row.status === 'draft' || row.status === 'scheduled'),
  };
}
export type NoticeView = NonNullable<Awaited<ReturnType<typeof getNotice>>>;

/** For staff home: how many wait for this very person. */
export async function countNoticesToDecide(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'notice:approve');
  if (noticesMode() === 'closed') return 0;
  return db.$count(
    memberNotice,
    and(
      eq(memberNotice.status, 'waiting'),
      sql`not (${actor.userId} = any (${memberNotice.editors}))`,
    ),
  );
}
