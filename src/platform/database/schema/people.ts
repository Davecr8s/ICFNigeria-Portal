import { sql } from 'drizzle-orm';
import { boolean, check, date, index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key, oneOf, steps, updatedAt } from './columns';
import { storedFile } from './shared';
import { chapterStatuses, chapterTransitions } from './transitions';

/**
 * One person known to the chapter, from application onwards. Separate from the sign-in account.
 * `chapter_status` changes only through chapter_status_change, and a Chapter ID never changes.
 */
export const member = pgTable(
  'member',
  {
    id: key(),
    userId: text('user_id')
      .unique()
      .references(() => user.id, { onDelete: 'restrict' }),
    chapterId: text('chapter_id').unique(),
    fullName: text('full_name').notNull(),
    contactEmail: text('contact_email'),
    chapterStatus: text('chapter_status', { enum: chapterStatuses }).notNull().default('pending'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf('member_chapter_status', t.chapterStatus, chapterStatuses),
    check(
      'member_active_has_chapter_id',
      sql`${t.chapterStatus} <> 'active' or ${t.chapterId} is not null`,
    ),
    check(
      'member_chapter_id_trimmed',
      sql`${t.chapterId} <> '' and ${t.chapterId} = btrim(${t.chapterId})`,
    ),
    index('member_contact_email_idx').on(sql`lower(${t.contactEmail})`),
  ],
);

export const chapterStatusChange = pgTable(
  'chapter_status_change',
  {
    id: key(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    fromStatus: text('from_status', { enum: chapterStatuses }),
    toStatus: text('to_status', { enum: chapterStatuses }).notNull(),
    reason: text('reason').notNull(),
    actorId: text('actor_id').references(() => user.id, { onDelete: 'restrict' }),
    changedAt: instant('changed_at').notNull().defaultNow(),
  },
  (t) => [
    steps('chapter_status_change_allowed', t.fromStatus, t.toStatus, chapterTransitions),
    index('chapter_status_change_member_idx').on(t.memberId, t.changedAt),
  ],
);

/** What the member chooses to share. Everything is optional and hidden until they decide (D05). */
export const memberProfile = pgTable('member_profile', {
  memberId: uuid('member_id')
    .primaryKey()
    .references(() => member.id, { onDelete: 'restrict' }),
  phone: text('phone'),
  city: text('city'),
  country: text('country'),
  biography: text('biography'),
  coachingNiche: text('coaching_niche'),
  linkedinUrl: text('linkedin_url'),
  birthday: date('birthday'),
  photoFileId: uuid('photo_file_id').references(() => storedFile.id, { onDelete: 'restrict' }),
  showInDirectory: boolean('show_in_directory').notNull().default(false),
  showEmail: boolean('show_email').notNull().default(false),
  showPhone: boolean('show_phone').notNull().default(false),
  updatedAt: updatedAt(),
});

/** What the person says. Never treat it as verified: see verified_global_id and verified_credential. */
export const affiliationClaim = pgTable(
  'affiliation_claim',
  {
    id: key(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    globalId: text('global_id'),
    credential: text('credential'),
    validUntil: date('valid_until'),
    submittedBy: text('submitted_by').references(() => user.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
  },
  (t) => [
    check('affiliation_claim_not_empty', sql`num_nonnulls(${t.globalId}, ${t.credential}) > 0`),
    index('affiliation_claim_member_idx').on(t.memberId),
  ],
);

const verification = () => ({
  id: key(),
  memberId: uuid('member_id')
    .notNull()
    .references(() => member.id, { onDelete: 'restrict' }),
  evidence: text('evidence').notNull(),
  evidenceFileId: uuid('evidence_file_id').references(() => storedFile.id, {
    onDelete: 'restrict',
  }),
  verifiedBy: text('verified_by')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' }),
  verifiedAt: instant('verified_at').notNull().defaultNow(),
  endedAt: instant('ended_at'),
  endReason: text('end_reason'),
});

/** Confirmed by Membership from evidence. A member without a Global ID simply has no row. */
export const verifiedGlobalId = pgTable(
  'verified_global_id',
  { ...verification(), globalId: text('global_id').notNull() },
  (t) => [
    uniqueIndex('verified_global_id_one_member')
      .on(t.globalId)
      .where(sql`${t.endedAt} is null`),
    uniqueIndex('verified_global_id_one_per_member')
      .on(t.memberId)
      .where(sql`${t.endedAt} is null`),
    check(
      'verified_global_id_normal_form',
      sql`${t.globalId} <> '' and ${t.globalId} = upper(btrim(${t.globalId}))`,
    ),
    check('verified_global_id_end', sql`(${t.endedAt} is null) = (${t.endReason} is null)`),
  ],
);

export const verifiedCredential = pgTable(
  'verified_credential',
  { ...verification(), credential: text('credential').notNull(), validUntil: date('valid_until') },
  (t) => [
    uniqueIndex('verified_credential_open')
      .on(t.memberId, t.credential)
      .where(sql`${t.endedAt} is null`),
    check('verified_credential_end', sql`(${t.endedAt} is null) = (${t.endReason} is null)`),
  ],
);

export const globalStatuses = ['not_claimed', 'claimed', 'valid', 'expired', 'unclear'] as const;

/** Dated findings about ICF Global status. The newest one is current; none means not claimed. */
export const globalStatusCheck = pgTable(
  'global_status_check',
  {
    id: key(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    status: text('status', { enum: globalStatuses }).notNull(),
    validUntil: date('valid_until'),
    source: text('source').notNull(),
    reportDate: date('report_date'),
    recordedBy: text('recorded_by').references(() => user.id, { onDelete: 'restrict' }),
    recordedAt: instant('recorded_at').notNull().defaultNow(),
  },
  (t) => [
    oneOf('global_status_check_status', t.status, globalStatuses),
    index('global_status_check_member_idx').on(t.memberId, t.recordedAt),
  ],
);
