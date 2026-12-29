import { and, asc, eq, exists, ilike, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Database } from '@/platform/database/client';
import {
  contactEnquiry,
  enquiryCategories,
  enquiryEndings,
  notification,
  user,
} from '@/platform/database/schema';
import { enquiryReference, enquiryTopics } from '@/platform/messages/support';
import { decide, type Actor } from '@/platform/permissions/policy';
import { NoticeError } from './errors';

export const enquiriesOpen = () => getEnv().ENQUIRIES_MODE === 'open';
export const enquiryPageSize = 25;
/** After so many days the overview says that somebody still waits. It erases nothing. */
export const lateAfterDays = 14;

function mayHandle(actor: Actor) {
  if (decide(actor, 'enquiry:handle') !== 'allowed') throw new NoticeError('not_allowed');
  if (!enquiriesOpen()) throw new NoticeError('closed');
}

const waiting = isNull(contactEnquiry.erasedAt);
const late = and(
  waiting,
  sql`${contactEnquiry.createdAt} < now() - make_interval(days => ${lateAfterDays})`,
);
const states: Record<string, SQL | undefined> = {
  Waiting: waiting,
  [`Waiting for more than ${lateAfterDays} days`]: late,
  Answered: eq(contactEnquiry.settledAs, 'answered'),
  Spam: eq(contactEnquiry.settledAs, 'spam'),
};
const topicFilter = (topic: string) => `About: ${topic}`;
export const enquiryFilters: readonly string[] = [
  ...Object.keys(states),
  ...Object.values(enquiryTopics).map(topicFilter),
];
function withFilter(status: string): SQL | undefined {
  const topic = enquiryCategories.find((one) => topicFilter(enquiryTopics[one]) === status);
  return topic ? eq(contactEnquiry.category, topic) : states[status];
}

/** `emailed`: erased because its email had gone, while the list was closed. */
export type EnquiryState = 'waiting' | 'answered' | 'spam' | 'emailed';
const stateOf = (row: typeof contactEnquiry.$inferSelect): EnquiryState =>
  row.settledAs ?? (row.erasedAt ? 'emailed' : 'waiting');

/** Those that wait first, the oldest of them on top. Then the others, the newest on top. */
export async function listEnquiries(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  mayHandle(actor);
  const text = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    withFilter(status),
    q
      ? or(
          ilike(contactEnquiry.fullName, text),
          ilike(contactEnquiry.email, text),
          ilike(contactEnquiry.subject, text),
          sql`'CE-' || left(${contactEnquiry.id}::text, 8) ilike ${text}`,
        )
      : undefined,
  );
  const rows = await db
    .select()
    .from(contactEnquiry)
    .where(wanted)
    .orderBy(
      sql`${contactEnquiry.erasedAt} is not null`,
      sql`case when ${contactEnquiry.erasedAt} is null then ${contactEnquiry.createdAt} end`,
      sql`${contactEnquiry.createdAt} desc`,
      asc(contactEnquiry.id),
    )
    .limit(enquiryPageSize)
    .offset((page - 1) * enquiryPageSize);
  return {
    // The message and the telephone number are only on the page of one enquiry, where looking is recorded.
    rows: rows.map((row) => ({
      id: row.id,
      reference: enquiryReference(row.id),
      name: row.fullName,
      subject: row.subject,
      topic: enquiryTopics[row.category],
      askedAt: row.createdAt,
      state: stateOf(row),
    })),
    total: await db.$count(contactEnquiry, wanted),
  };
}

/** One enquiry. Every look at words that are still there is recorded. Null when there is no such enquiry. */
export async function getEnquiry(db: Database, actor: Actor, id: string) {
  mayHandle(actor);
  if (!z.uuid().safeParse(id.toLowerCase()).success) return null;
  const [found] = await db
    .select({ row: contactEnquiry, settledBy: user.name })
    .from(contactEnquiry)
    .leftJoin(user, eq(user.id, contactEnquiry.settledBy))
    .where(eq(contactEnquiry.id, id.toLowerCase()));
  if (!found) return null;
  const { row, settledBy } = found;
  const [email] = await db
    .select({ status: notification.status })
    .from(notification)
    .where(and(eq(notification.kind, 'contact.asked'), eq(notification.targetId, row.id)));
  if (!row.erasedAt)
    await recordAudit(db, {
      actorId: actor.userId,
      action: 'contact.viewed',
      targetType: 'contact_enquiry',
      targetId: row.id,
    });
  return {
    id: row.id,
    reference: enquiryReference(row.id),
    topic: enquiryTopics[row.category],
    askedAt: row.createdAt,
    state: stateOf(row),
    settledBy,
    erasedAt: row.erasedAt,
    /** Whether the mailbox has it too. Only "sent" says so. */
    emailed: email?.status === 'sent',
    words: row.erasedAt
      ? null
      : {
          name: row.fullName!,
          email: row.email!,
          phone: row.phone,
          subject: row.subject!,
          message: row.message!,
        },
  };
}
export type EnquiryView = NonNullable<Awaited<ReturnType<typeof getEnquiry>>>;

const nothingLeft = { fullName: null, email: null, phone: null, subject: null, message: null };

/** Marks one as answered or as spam. Its words are erased at once and for good. The day and subject area stay. */
export async function settleEnquiry(db: Database, actor: Actor, input: unknown) {
  mayHandle(actor);
  const parsed = z.object({ enquiry: z.uuid(), ending: z.enum(enquiryEndings) }).safeParse(input);
  if (!parsed.success) throw new NoticeError('invalid_input');
  const { enquiry, ending } = parsed.data;
  await db.transaction(async (tx) => {
    const settled = await tx
      .update(contactEnquiry)
      .set({ ...nothingLeft, erasedAt: new Date(), settledAs: ending, settledBy: actor.userId })
      .where(and(eq(contactEnquiry.id, enquiry), waiting))
      .returning({ category: contactEnquiry.category });
    // Somebody else was first, or it never existed.
    if (!settled.length) throw new NoticeError('not_open');
    await recordAudit(tx, {
      actorId: actor.userId,
      action: ending === 'answered' ? 'contact.answered' : 'contact.marked_as_spam',
      targetType: 'contact_enquiry',
      targetId: enquiry,
      metadata: { category: settled[0]!.category },
    });
  });
}

/** For the overview. Null while the list is closed, because then nothing waits here. */
export async function countWaitingEnquiries(db: Database, actor: Actor) {
  if (decide(actor, 'enquiry:handle') !== 'allowed') throw new NoticeError('not_allowed');
  if (!enquiriesOpen()) return null;
  return {
    waiting: await db.$count(contactEnquiry, waiting),
    late: await db.$count(contactEnquiry, late),
  };
}

/**
 * For the worker. If the list was open once and is closed now, nobody can mark what is left, so it goes as soon as its
 * email has gone, as everywhere else. One whose email could not be sent stays.
 */
export async function eraseEmailedEnquiries(db: Database): Promise<number> {
  if (enquiriesOpen()) return 0;
  const rows = await db
    .update(contactEnquiry)
    .set({ ...nothingLeft, erasedAt: new Date() })
    .where(
      and(
        waiting,
        exists(
          db
            .select({ one: sql`1` })
            .from(notification)
            .where(
              and(
                eq(notification.kind, 'contact.asked'),
                eq(notification.targetId, sql`${contactEnquiry.id}::text`),
                eq(notification.status, 'sent'),
                isNotNull(notification.settledAt),
              ),
            ),
        ),
      ),
    )
    .returning({ id: contactEnquiry.id });
  return rows.length;
}
