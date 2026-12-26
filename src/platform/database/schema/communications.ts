import { sql } from 'drizzle-orm';
import { check, date, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key, oneOf, updatedAt } from './columns';
import { approvalRequest, storedFile } from './shared';

const by = (name: string) => text(name).references(() => user.id, { onDelete: 'restrict' });

/** Suspended and closed members are never an audience. */
export const noticeAudiences = ['active', 'lapsed', 'pending'] as const;
export const noticeStatuses = [
  'draft',
  'waiting',
  'scheduled',
  'sent',
  // Every step was done, but this environment does not send notices.
  'rehearsed',
  'cancelled',
] as const;

/** One message about membership from the chapter to many members. The words are frozen when it is sent for approval. */
export const memberNotice = pgTable(
  'member_notice',
  {
    id: key(),
    status: text('status', { enum: noticeStatuses }).notNull().default('draft'),
    title: text('title').notNull(),
    body: text('body').notNull(),
    audience: text('audience', { enum: noticeAudiences }).array().notNull(),
    /** The day it goes out in Lagos. Empty means as soon as it is approved. */
    sendOn: date('send_on', { mode: 'string' }),
    /** The day of the only reminder, for people who have not opened it. */
    remindOn: date('remind_on', { mode: 'string' }),
    draftedBy: by('drafted_by').notNull(),
    /** Everyone who worked on the words. None of them may approve it. */
    editors: text('editors').array().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    approvalRequestId: uuid('approval_request_id')
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    /** How many people it would have reached when it was sent for approval. */
    expectedCount: integer('expected_count'),
    /** Set when it was stopped because many more people would have got it than were approved. */
    stoppedCount: integer('stopped_count'),
    settledAt: instant('settled_at'),
    sentCount: integer('sent_count'),
    leftOutCount: integer('left_out_count'),
    remindedAt: instant('reminded_at'),
    reminderCount: integer('reminder_count'),
    cancelledBy: by('cancelled_by'),
    cancelReason: text('cancel_reason'),
  },
  (t) => [
    oneOf('member_notice_status', t.status, noticeStatuses),
    check(
      'member_notice_audience',
      sql`cardinality(${t.audience}) between 1 and 3 and ${t.audience} <@ array['active', 'lapsed', 'pending']`,
    ),
    check(
      'member_notice_words',
      sql`length(btrim(${t.title})) between 3 and 120 and length(btrim(${t.body})) between 10 and 4000`,
    ),
    check('member_notice_editors', sql`${t.draftedBy} = any (${t.editors})`),
    check('member_notice_reminder', sql`${t.sendOn} is null or ${t.remindOn} > ${t.sendOn}`),
    check(
      'member_notice_approval',
      sql`${t.status} in ('draft', 'cancelled') or (${t.approvalRequestId} is not null and ${t.expectedCount} is not null)`,
    ),
    check(
      'member_notice_settled',
      sql`(${t.status} in ('sent', 'rehearsed', 'cancelled')) = (${t.settledAt} is not null) and (${t.status} in ('sent', 'rehearsed')) = (${t.sentCount} is not null) and (${t.sentCount} is null) = (${t.leftOutCount} is null)`,
    ),
    check(
      'member_notice_cancelled',
      sql`(${t.status} = 'cancelled') = (${t.cancelledBy} is not null) and (${t.cancelledBy} is null) = (${t.cancelReason} is null)`,
    ),
    check(
      'member_notice_reminded',
      sql`(${t.remindedAt} is null) = (${t.reminderCount} is null) and (${t.remindedAt} is null or (${t.status} = 'sent' and ${t.remindOn} is not null))`,
    ),
    index('member_notice_due_idx')
      .on(t.sendOn)
      .where(sql`${t.status} = 'scheduled'`),
    index('member_notice_created_idx').on(t.createdAt),
  ],
);

/** A document or web page for current members. It opens only after somebody else approved it. */
export const memberResource = pgTable(
  'member_resource',
  {
    id: key(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    url: text('url'),
    fileId: uuid('file_id')
      .unique()
      .references(() => storedFile.id, { onDelete: 'restrict' }),
    addedBy: by('added_by').notNull(),
    /** Decides who may approve it: the Membership Director, or another office if they added it. */
    addedAs: text('added_as', { enum: ['membership_director', 'membership_support'] }).notNull(),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    publishedAt: instant('published_at'),
    removedAt: instant('removed_at'),
    removedBy: by('removed_by'),
    removeReason: text('remove_reason'),
  },
  (t) => [
    oneOf('member_resource_added_as', t.addedAs, ['membership_director', 'membership_support']),
    check('member_resource_one_source', sql`num_nonnulls(${t.url}, ${t.fileId}) = 1`),
    check('member_resource_https', sql`${t.url} ~ '^https://[^/@[:space:]]+(/|$)'`),
    check(
      'member_resource_words',
      sql`length(btrim(${t.title})) between 3 and 120 and length(btrim(${t.description})) between 5 and 500`,
    ),
    check(
      'member_resource_removed',
      sql`num_nonnulls(${t.removedAt}, ${t.removedBy}, ${t.removeReason}) in (0, 3) and (${t.removedAt} is null or ${t.publishedAt} is not null)`,
    ),
    index('member_resource_open_idx')
      .on(t.publishedAt)
      .where(sql`${t.removedAt} is null`),
  ],
);
