import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key, oneOf, steps, updatedAt } from './columns';
import { approvalRequest, storedFile } from './shared';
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
    // Needed to suspend, to lift a suspension and to close a membership. See migration 0009.
    requestId: uuid('request_id')
      .unique()
      .references((): AnyPgColumn => memberRequest.id, { onDelete: 'restrict' }),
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
  /** A state of Nigeria, or a region elsewhere. */
  region: text('region'),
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

export const memberRequestKinds = [
  'global_id',
  'global_id_end',
  'credential',
  'merge',
  'link_account',
  'recover_email',
  'chapter_status',
  'full_name',
] as const;
export const mergeBases = ['document', 'global_id', 'contact', 'name_or_email'] as const;

/**
 * A protected change that one person asks for and another decides. The reason and the decision are in the
 * shared approval tables. `value` is the new one, and `old_value` what stood there when it was asked.
 */
export const memberRequest = pgTable(
  'member_request',
  {
    id: key(),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    kind: text('kind', { enum: memberRequestKinds }).notNull(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    /** The duplicate, for a merge. It is closed and linked, never deleted. */
    otherMemberId: uuid('other_member_id').references(() => member.id, { onDelete: 'restrict' }),
    value: text('value'),
    oldValue: text('old_value'),
    validUntil: date('valid_until'),
    /** The day the evidence describes. */
    evidenceOn: date('evidence_on'),
    basis: text('basis', { enum: mergeBases }),
    evidenceFileId: uuid('evidence_file_id').references(() => storedFile.id, {
      onDelete: 'restrict',
    }),
    createdAt: createdAt(),
    /** Set once approved, returned or withdrawn. */
    settledAt: instant('settled_at'),
    appliedAt: instant('applied_at'),
  },
  (t) => [
    oneOf('member_request_kind', t.kind, memberRequestKinds),
    oneOf('member_request_basis', t.basis, mergeBases),
    check(
      'member_request_merge',
      sql`(${t.kind} = 'merge') = (${t.otherMemberId} is not null) and (${t.kind} = 'merge') = (${t.basis} is not null) and ${t.otherMemberId} is distinct from ${t.memberId}`,
    ),
    check(
      'member_request_value',
      sql`(${t.value} is null) = (${t.kind} in ('merge', 'global_id_end'))`,
    ),
    check('member_request_applied', sql`${t.appliedAt} is null or ${t.settledAt} is not null`),
    uniqueIndex('member_request_one_open')
      .on(t.memberId, t.kind)
      .where(sql`${t.settledAt} is null`),
    index('member_request_open_idx').on(t.settledAt, t.createdAt),
  ],
);

/** Two records of one person, joined. Nothing moves except the account: the history stays where it was written. */
export const memberMerge = pgTable('member_merge', {
  requestId: uuid('request_id')
    .primaryKey()
    .references(() => memberRequest.id, { onDelete: 'restrict' }),
  /** The record that stays in use. */
  memberId: uuid('member_id')
    .notNull()
    .references(() => member.id, { onDelete: 'restrict' }),
  duplicateMemberId: uuid('duplicate_member_id')
    .notNull()
    .unique()
    .references(() => member.id, { onDelete: 'restrict' }),
  accountMoved: boolean('account_moved').notNull(),
  mergedAt: instant('merged_at').notNull().defaultNow(),
});

export const inviteAnswers = ['accepted', 'declined', 'cancelled'] as const;

/** Offers a record to one account. The person signs in with that address and says that the record is theirs. */
export const memberInvite = pgTable(
  'member_invite',
  {
    id: key(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    /** Set when the address already had an account, so two people agreed. */
    requestId: uuid('request_id')
      .unique()
      .references(() => memberRequest.id, { onDelete: 'restrict' }),
    reason: text('reason').notNull(),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    expiresAt: instant('expires_at').notNull(),
    answer: text('answer', { enum: inviteAnswers }),
    answeredAt: instant('answered_at'),
  },
  (t) => [
    oneOf('member_invite_answer', t.answer, inviteAnswers),
    check('member_invite_answered', sql`(${t.answer} is null) = (${t.answeredAt} is null)`),
    uniqueIndex('member_invite_one_per_member')
      .on(t.memberId)
      .where(sql`${t.answer} is null`),
    uniqueIndex('member_invite_one_per_user')
      .on(t.userId)
      .where(sql`${t.answer} is null`),
  ],
);

export const activationOutcomes = ['replaced', 'invited', 'closed'] as const;

/**
 * Someone says that they are already a member and asks for an account. Only what they typed: it proves nothing about a
 * record and changes none. Membership sees it once the address is confirmed.
 */
export const activationRequest = pgTable(
  'activation_request',
  {
    id: key(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    fullName: text('full_name').notNull(),
    claimedChapterId: text('claimed_chapter_id'),
    claimedGlobalId: text('claimed_global_id'),
    createdAt: createdAt(),
    /** When the person used the link in the email. */
    confirmedAt: instant('confirmed_at'),
    outcome: text('outcome', { enum: activationOutcomes }),
    /** Why Membership closed it. The person is not told. */
    reason: text('reason'),
    settledBy: text('settled_by').references(() => user.id, { onDelete: 'restrict' }),
    settledAt: instant('settled_at'),
  },
  (t) => [
    oneOf('activation_request_outcome', t.outcome, activationOutcomes),
    check('activation_request_settled', sql`(${t.outcome} is null) = (${t.settledAt} is null)`),
    // Membership answers only what a person confirmed, and always says who and, when it closes one, why.
    check(
      'activation_request_answered',
      sql`coalesce(${t.outcome}, 'replaced') = 'replaced' or (${t.confirmedAt} is not null and ${t.settledBy} is not null)`,
    ),
    check(
      'activation_request_reason',
      sql`(${t.outcome} is not distinct from 'closed') = (${t.reason} is not null)`,
    ),
    check('activation_request_self', sql`${t.settledBy} is distinct from ${t.userId}`),
    uniqueIndex('activation_request_one_open')
      .on(t.userId)
      .where(sql`${t.outcome} is null`),
  ],
);

export const emailChangeResults = ['used', 'cancelled'] as const;

/** A new sign-in address that waits until someone opens the link sent to it. Holds a fingerprint of the link only. */
export const emailChange = pgTable(
  'email_change',
  {
    id: key(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    /** Set for a recovery that Membership approved. Empty when the person asked while signed in. */
    requestId: uuid('request_id')
      .unique()
      .references(() => memberRequest.id, { onDelete: 'restrict' }),
    oldEmail: text('old_email').notNull(),
    newEmail: text('new_email').notNull(),
    tokenHash: text('token_hash').unique(),
    createdAt: createdAt(),
    expiresAt: instant('expires_at').notNull(),
    result: text('result', { enum: emailChangeResults }),
    settledAt: instant('settled_at'),
  },
  (t) => [
    oneOf('email_change_result', t.result, emailChangeResults),
    check('email_change_settled', sql`(${t.result} is null) = (${t.settledAt} is null)`),
    uniqueIndex('email_change_one_open')
      .on(t.userId)
      .where(sql`${t.settledAt} is null`),
  ],
);

export const privacyKinds = ['correction', 'copy', 'deletion', 'limit'] as const;
export const privacyStatuses = ['received', 'assigned', 'done', 'declined', 'withdrawn'] as const;

/** What someone asks about their own data. Never carried out by the portal itself: a person answers it. */
export const privacyRequest = pgTable(
  'privacy_request',
  {
    id: key(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    kind: text('kind', { enum: privacyKinds }).notNull(),
    details: text('details').notNull(),
    createdAt: createdAt(),
    status: text('status', { enum: privacyStatuses }).notNull().default('received'),
    assignedTo: text('assigned_to').references(() => user.id, { onDelete: 'restrict' }),
    /** What the person is told. */
    answer: text('answer'),
    settledBy: text('settled_by').references(() => user.id, { onDelete: 'restrict' }),
    settledAt: instant('settled_at'),
  },
  (t) => [
    oneOf('privacy_request_kind', t.kind, privacyKinds),
    oneOf('privacy_request_status', t.status, privacyStatuses),
    check(
      'privacy_request_not_own',
      sql`${t.assignedTo} is distinct from ${t.userId} and (${t.settledBy} is distinct from ${t.userId} or ${t.status} = 'withdrawn')`,
    ),
    check(
      'privacy_request_assigned',
      sql`${t.status} not in ('assigned', 'done', 'declined') or ${t.assignedTo} is not null`,
    ),
    check(
      'privacy_request_settled',
      sql`(${t.status} in ('done', 'declined', 'withdrawn')) = (${t.settledAt} is not null) and (${t.settledAt} is null) = (${t.settledBy} is null) and (${t.status} in ('done', 'declined')) = (${t.answer} is not null)`,
    ),
    uniqueIndex('privacy_request_one_open')
      .on(t.userId, t.kind)
      .where(sql`${t.settledAt} is null`),
    index('privacy_request_open_idx').on(t.settledAt, t.createdAt),
  ],
);

/** Every step of a privacy request, in order. Append-only. */
export const privacyRequestStep = pgTable(
  'privacy_request_step',
  {
    id: key(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => privacyRequest.id, { onDelete: 'restrict' }),
    status: text('status', { enum: privacyStatuses }).notNull(),
    assignedTo: text('assigned_to').references(() => user.id, { onDelete: 'restrict' }),
    /** For staff only. The person never sees it. */
    note: text('note'),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
  },
  (t) => [
    oneOf('privacy_request_step_status', t.status, privacyStatuses),
    index('privacy_request_step_request_idx').on(t.requestId, t.createdAt),
  ],
);
