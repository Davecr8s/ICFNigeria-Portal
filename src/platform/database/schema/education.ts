import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key, oneOf, updatedAt } from './columns';
import { member } from './people';
import { approvalRequest, storedFile } from './shared';

const by = (name: string) => text(name).references(() => user.id, { onDelete: 'restrict' });

export const eventVisibilities = ['public', 'members', 'invited'] as const;
const eventStatuses = ['draft', 'published', 'cancelled', 'completed'] as const;

/** Undecided rules stay empty: visibility (D12) and minimum attendance (D11). */
export const event = pgTable(
  'event',
  {
    id: key(),
    title: text('title').notNull(),
    description: text('description'),
    hostName: text('host_name'),
    startsAt: instant('starts_at').notNull(),
    endsAt: instant('ends_at').notNull(),
    timeZone: text('time_zone').notNull(),
    capacity: integer('capacity'),
    visibility: text('visibility', { enum: eventVisibilities }),
    status: text('status', { enum: eventStatuses }).notNull().default('draft'),
    attendanceMinimumMinutes: integer('attendance_minimum_minutes'),
    creditStatement: text('credit_statement'),
    creditAuthorisedBy: by('credit_authorised_by'),
    zoomMeetingId: text('zoom_meeting_id').unique(),
    approvalRequestId: uuid('approval_request_id')
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    createdBy: by('created_by').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    publishedAt: instant('published_at'),
    cancelledAt: instant('cancelled_at'),
    cancelReason: text('cancel_reason'),
  },
  (t) => [
    oneOf('event_visibility', t.visibility, eventVisibilities),
    oneOf('event_status', t.status, eventStatuses),
    check('event_period', sql`${t.endsAt} > ${t.startsAt}`),
    check('event_capacity', sql`${t.capacity} > 0`),
    check('event_minimum', sql`${t.attendanceMinimumMinutes} > 0`),
    check(
      'event_credit_authorised',
      sql`(${t.creditStatement} is null) = (${t.creditAuthorisedBy} is null)`,
    ),
    check(
      'event_published',
      sql`${t.status} not in ('published', 'completed') or num_nonnulls(${t.publishedAt}, ${t.visibility}, ${t.approvalRequestId}) = 3`,
    ),
    check(
      'event_cancelled',
      sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null) and (${t.cancelledAt} is null) = (${t.cancelReason} is null)`,
    ),
  ],
);

export const registration = pgTable(
  'registration',
  {
    id: key(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => event.id, { onDelete: 'restrict' }),
    memberId: uuid('member_id').references(() => member.id, { onDelete: 'restrict' }),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    status: text('status', { enum: ['registered', 'cancelled'] })
      .notNull()
      .default('registered'),
    providerRegistrantId: text('provider_registrant_id'),
    createdAt: createdAt(),
    cancelledAt: instant('cancelled_at'),
  },
  (t) => [
    unique('registration_id_event').on(t.id, t.eventId),
    uniqueIndex('registration_one_per_email')
      .on(t.eventId, sql`lower(${t.email})`)
      .where(sql`${t.status} = 'registered'`),
    uniqueIndex('registration_one_per_member')
      .on(t.eventId, t.memberId)
      .where(sql`${t.status} = 'registered'`),
    unique('registration_provider').on(t.eventId, t.providerRegistrantId),
    oneOf('registration_status', t.status, ['registered', 'cancelled']),
    check(
      'registration_cancelled',
      sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null)`,
    ),
  ],
);

export const attendanceImport = pgTable(
  'attendance_import',
  {
    id: key(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => event.id, { onDelete: 'restrict' }),
    source: text('source', { enum: ['csv', 'zoom'] }).notNull(),
    contentSha256: text('content_sha256').notNull(),
    fileId: uuid('file_id').references(() => storedFile.id, { onDelete: 'restrict' }),
    importedBy: by('imported_by'),
    importedAt: instant('imported_at').notNull().defaultNow(),
  },
  (t) => [
    unique('attendance_import_id_event').on(t.id, t.eventId),
    unique('attendance_import_content').on(t.eventId, t.contentSha256),
    oneOf('attendance_import_source', t.source, ['csv', 'zoom']),
    check('attendance_import_sha256', sql`${t.contentSha256} ~ '^[0-9a-f]{64}$'`),
  ],
);

/** One join as reported. The report never changes; only its match to a registration does. */
export const attendanceEntry = pgTable(
  'attendance_entry',
  {
    id: key(),
    importId: uuid('import_id').notNull(),
    eventId: uuid('event_id').notNull(),
    rowNumber: integer('row_number').notNull(),
    reportedName: text('reported_name'),
    reportedEmail: text('reported_email'),
    joinedAt: instant('joined_at').notNull(),
    leftAt: instant('left_at').notNull(),
    registrationId: uuid('registration_id'),
    matchedBy: by('matched_by'),
    matchReason: text('match_reason'),
  },
  (t) => [
    unique('attendance_entry_row').on(t.importId, t.rowNumber),
    foreignKey({
      name: 'attendance_entry_import_fk',
      columns: [t.importId, t.eventId],
      foreignColumns: [attendanceImport.id, attendanceImport.eventId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'attendance_entry_registration_fk',
      columns: [t.registrationId, t.eventId],
      foreignColumns: [registration.id, registration.eventId],
    }).onDelete('restrict'),
    check('attendance_entry_period', sql`${t.leftAt} >= ${t.joinedAt}`),
    check(
      'attendance_entry_match_reason',
      sql`(${t.registrationId} is null) = (${t.matchReason} is null)`,
    ),
    index('attendance_entry_registration_idx').on(t.registrationId),
  ],
);

const outcomes = ['eligible', 'not_eligible', 'exception'] as const;

/** Append-only. The newest decision for a registration is the current one. */
export const eligibilityDecision = pgTable(
  'eligibility_decision',
  {
    id: key(),
    registrationId: uuid('registration_id')
      .notNull()
      .references(() => registration.id, { onDelete: 'restrict' }),
    minutesAttended: integer('minutes_attended').notNull(),
    minimumMinutes: integer('minimum_minutes').notNull(),
    outcome: text('outcome', { enum: outcomes }).notNull(),
    reason: text('reason'),
    decidedBy: by('decided_by').notNull(),
    decidedAt: instant('decided_at').notNull().defaultNow(),
  },
  (t) => [
    unique('eligibility_decision_id_registration').on(t.id, t.registrationId),
    oneOf('eligibility_decision_outcome', t.outcome, outcomes),
    check(
      'eligibility_decision_minutes',
      sql`${t.minutesAttended} >= 0 and ${t.minimumMinutes} > 0`,
    ),
    check(
      'eligibility_decision_rule',
      sql`(${t.outcome} = 'eligible') = (${t.minutesAttended} >= ${t.minimumMinutes})`,
    ),
    check(
      'eligibility_decision_reason',
      sql`${t.outcome} <> 'exception' or ${t.reason} is not null`,
    ),
    index('eligibility_decision_registration_idx').on(t.registrationId, t.decidedAt),
  ],
);

/** The reviewed list sent for approval. */
export const certificateBatch = pgTable('certificate_batch', {
  id: key(),
  eventId: uuid('event_id')
    .notNull()
    .references(() => event.id, { onDelete: 'restrict' }),
  approvalRequestId: uuid('approval_request_id')
    .notNull()
    .unique()
    .references(() => approvalRequest.id, { onDelete: 'restrict' }),
  createdAt: createdAt(),
});

export const certificateBatchItem = pgTable(
  'certificate_batch_item',
  {
    id: key(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => certificateBatch.id, { onDelete: 'restrict' }),
    registrationId: uuid('registration_id').notNull(),
    decisionId: uuid('decision_id').notNull(),
  },
  (t) => [
    unique('certificate_batch_item_once').on(t.batchId, t.registrationId),
    unique('certificate_batch_item_id_registration').on(t.id, t.registrationId),
    foreignKey({
      name: 'certificate_batch_item_decision_fk',
      columns: [t.decisionId, t.registrationId],
      foreignColumns: [eligibilityDecision.id, eligibilityDecision.registrationId],
    }).onDelete('restrict'),
  ],
);

/** Never deleted. A wrong certificate is revoked, and its replacement points back to it. */
export const certificate = pgTable(
  'certificate',
  {
    id: key(),
    number: text('number').notNull().unique(),
    registrationId: uuid('registration_id').notNull(),
    batchItemId: uuid('batch_item_id').notNull().unique(),
    recipientName: text('recipient_name').notNull(),
    issuedAt: instant('issued_at').notNull().defaultNow(),
    fileId: uuid('file_id').references(() => storedFile.id, { onDelete: 'restrict' }),
    replacesCertificateId: uuid('replaces_certificate_id')
      .unique()
      .references((): AnyPgColumn => certificate.id, { onDelete: 'restrict' }),
    revokedAt: instant('revoked_at'),
    revokedBy: by('revoked_by'),
    revokeReason: text('revoke_reason'),
  },
  (t) => [
    uniqueIndex('certificate_one_valid')
      .on(t.registrationId)
      .where(sql`${t.revokedAt} is null`),
    foreignKey({
      name: 'certificate_batch_item_fk',
      columns: [t.batchItemId, t.registrationId],
      foreignColumns: [certificateBatchItem.id, certificateBatchItem.registrationId],
    }).onDelete('restrict'),
    check(
      'certificate_revoked',
      sql`num_nonnulls(${t.revokedAt}, ${t.revokedBy}, ${t.revokeReason}) in (0, 3)`,
    ),
  ],
);
