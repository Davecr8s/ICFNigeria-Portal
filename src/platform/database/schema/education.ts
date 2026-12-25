import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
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

/**
 * One version of a rule for who may get a certificate. It never changes, and counts only once its request is approved.
 * Empty until ICF Nigeria decides its threshold (D11).
 */
export const attendanceRule = pgTable(
  'attendance_rule',
  {
    id: key(),
    name: text('name').notNull(),
    version: integer('version').notNull().default(1),
    minimumMinutes: integer('minimum_minutes').notNull(),
    /** Only time between the planned start and end counts. Otherwise all time in the session does. */
    scheduledOnly: boolean('scheduled_only').notNull().default(true),
    /** Empty only for rules from before P28, which can no longer be used. */
    approvalRequestId: uuid('approval_request_id')
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    createdBy: by('created_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('attendance_rule_version').on(t.name, t.version),
    check('attendance_rule_minimum', sql`${t.minimumMinutes} > 0 and ${t.version} > 0`),
  ],
);

export const eventVisibilities = ['public', 'members', 'invited'] as const;
const eventStatuses = ['draft', 'published', 'cancelled', 'completed'] as const;

/** An undecided rule stays empty, such as minimum attendance (D11). The joining link is in its own table. */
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
    /** People without a membership may register too. Only for a public event. */
    guestsAllowed: boolean('guests_allowed').notNull().default(false),
    imageFileId: uuid('image_file_id').references(() => storedFile.id, { onDelete: 'restrict' }),
    /** What the picture shows, for people who cannot see it. */
    imageAlt: text('image_alt'),
    attendanceRuleId: uuid('attendance_rule_id').references(() => attendanceRule.id, {
      onDelete: 'restrict',
    }),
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
    check('event_guests', sql`not ${t.guestsAllowed} or ${t.visibility} = 'public'`),
    check('event_image', sql`(${t.imageFileId} is null) = (${t.imageAlt} is null)`),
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

const changeStatuses = ['waiting', 'applied', 'returned', 'withdrawn'] as const;

/** New details for a published event. Nobody sees them until they are approved, and then the event takes them over. */
export const eventChange = pgTable(
  'event_change',
  {
    id: key(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => event.id, { onDelete: 'restrict' }),
    startsAt: instant('starts_at').notNull(),
    endsAt: instant('ends_at').notNull(),
    description: text('description').notNull(),
    hostName: text('host_name').notNull(),
    capacity: integer('capacity').notNull(),
    imageFileId: uuid('image_file_id').references(() => storedFile.id, { onDelete: 'restrict' }),
    imageAlt: text('image_alt'),
    status: text('status', { enum: changeStatuses }).notNull().default('waiting'),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    settledAt: instant('settled_at'),
  },
  (t) => [
    uniqueIndex('event_change_one_waiting')
      .on(t.eventId)
      .where(sql`${t.status} = 'waiting'`),
    oneOf('event_change_status', t.status, changeStatuses),
    check('event_change_period', sql`${t.endsAt} > ${t.startsAt}`),
    check('event_change_capacity', sql`${t.capacity} > 0`),
    check('event_change_image', sql`(${t.imageFileId} is null) = (${t.imageAlt} is null)`),
    check('event_change_settled', sql`(${t.status} = 'waiting') = (${t.settledAt} is null)`),
  ],
);

/** How to join. Kept apart, so that a query about events never carries it. Only people with a place see it. */
export const eventJoining = pgTable('event_joining', {
  eventId: uuid('event_id')
    .primaryKey()
    .references(() => event.id, { onDelete: 'restrict' }),
  link: text('link').notNull(),
  note: text('note'),
  updatedBy: by('updated_by').notNull(),
  updatedAt: updatedAt(),
});

/**
 * Someone without a membership who asked for a place. It holds no place until the link sent to the address is used.
 * It is never a member record.
 */
export const eventGuest = pgTable(
  'event_guest',
  {
    id: key(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => event.id, { onDelete: 'restrict' }),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    /** The privacy notice shown. Empty while ICF Nigeria has not approved one. */
    privacyVersion: text('privacy_version'),
    askedAt: instant('asked_at').notNull().defaultNow(),
    confirmedAt: instant('confirmed_at'),
  },
  (t) => [
    unique('event_guest_id_event').on(t.id, t.eventId),
    uniqueIndex('event_guest_one_open')
      .on(t.eventId, sql`lower(${t.email})`)
      .where(sql`${t.confirmedAt} is null`),
  ],
);

/** The meeting or webinar of an event. Its number is on the event. Passcodes and links of the host are never stored. */
export const eventSession = pgTable(
  'event_session',
  {
    eventId: uuid('event_id')
      .primaryKey()
      .references(() => event.id, { onDelete: 'restrict' }),
    kind: text('kind', { enum: ['meeting', 'webinar'] }).notNull(),
    /** Made by the portal, which then keeps it in step. One that was typed in by hand is left alone. */
    managed: boolean('managed').notNull().default(false),
    updatedBy: by('updated_by').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [oneOf('event_session_kind', t.kind, ['meeting', 'webinar'])],
);

const syncStatuses = ['waiting', 'done', 'failed'] as const;

/**
 * Whether Zoom has caught up with the portal, for one session or one registration. It says only that something
 * changed. The job reads what should be true now, so a repeat or a late job does no harm.
 */
export const zoomSync = pgTable(
  'zoom_sync',
  {
    id: key(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => eventSession.eventId, { onDelete: 'restrict' }),
    /** Empty for the session itself. */
    registrationId: uuid('registration_id'),
    status: text('status', { enum: syncStatuses }).notNull().default('waiting'),
    /** Goes up with every change, so that a job cannot call an older state done. */
    version: integer('version').notNull().default(1),
    attempts: integer('attempts').notNull().default(0),
    /** A short code of our own, never the words of the provider. */
    lastError: text('last_error'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('zoom_sync_once').on(t.eventId, t.registrationId).nullsNotDistinct(),
    foreignKey({
      name: 'zoom_sync_registration_fk',
      columns: [t.registrationId, t.eventId],
      foreignColumns: [registration.id, registration.eventId],
    }).onDelete('restrict'),
    oneOf('zoom_sync_status', t.status, syncStatuses),
    check('zoom_sync_error', sql`${t.lastError} ~ '^[a-z_]{1,40}$'`),
    check('zoom_sync_failed', sql`${t.status} <> 'failed' or ${t.lastError} is not null`),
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
    guestId: uuid('guest_id').unique(),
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
    foreignKey({
      name: 'registration_guest_fk',
      columns: [t.guestId, t.eventId],
      foreignColumns: [eventGuest.id, eventGuest.eventId],
    }).onDelete('restrict'),
    check('registration_one_person', sql`num_nonnulls(${t.memberId}, ${t.guestId}) <= 1`),
    oneOf('registration_status', t.status, ['registered', 'cancelled']),
    check(
      'registration_cancelled',
      sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null)`,
    ),
  ],
);

/** Which part of 03/04/2027 comes first. "Year" is 2027-04-03. */
export const dayOrders = ['year', 'day', 'month'] as const;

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
    /** The version that this one replaces. The newest version of an event counts. */
    replacesId: uuid('replaces_id').references((): AnyPgColumn => attendanceImport.id, {
      onDelete: 'restrict',
    }),
    replaceReason: text('replace_reason'),
    /** How the file was read, so that anyone can repeat it from the original. */
    headingRow: integer('heading_row'),
    nameColumn: text('name_column'),
    emailColumn: text('email_column'),
    registrantColumn: text('registrant_column'),
    joinedColumn: text('joined_column'),
    leftColumn: text('left_column'),
    dayOrder: text('day_order', { enum: dayOrders }),
    timeZone: text('time_zone'),
    /** Rows of the file that could not be read, and why they may stay out. */
    leftOut: integer('left_out').notNull().default(0),
    leftOutReason: text('left_out_reason'),
  },
  (t) => [
    unique('attendance_import_id_event').on(t.id, t.eventId),
    unique('attendance_import_content').on(t.eventId, t.contentSha256),
    unique('attendance_import_replaces').on(t.replacesId),
    oneOf('attendance_import_source', t.source, ['csv', 'zoom']),
    oneOf('attendance_import_day_order', t.dayOrder, dayOrders),
    check(
      'attendance_import_reason',
      sql`(${t.replacesId} is null) = (${t.replaceReason} is null) and ${t.leftOut} >= 0 and (${t.leftOut} = 0) = (${t.leftOutReason} is null)`,
    ),
    check('attendance_import_sha256', sql`${t.contentSha256} ~ '^[0-9a-f]{64}$'`),
  ],
);

const reviewOutcomes = ['matched', 'not_registered', 'not_a_person', 'repeat'] as const;
const setAside = ['not_registered', 'not_a_person', 'repeat'] as const;

/**
 * One join as reported. The report never changes. Who it belongs to is a copy of the newest review, which the
 * database keeps in step. With neither a registration nor a reason to set it aside, the row waits for a person.
 */
export const attendanceEntry = pgTable(
  'attendance_entry',
  {
    id: key(),
    importId: uuid('import_id').notNull(),
    eventId: uuid('event_id').notNull(),
    rowNumber: integer('row_number').notNull(),
    reportedName: text('reported_name'),
    reportedEmail: text('reported_email'),
    /** The provider's number for the registration, when the report has one. */
    reportedRegistrantId: text('reported_registrant_id'),
    joinedAt: instant('joined_at').notNull(),
    leftAt: instant('left_at').notNull(),
    registrationId: uuid('registration_id'),
    setAside: text('set_aside', { enum: setAside }),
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
      sql`(num_nonnulls(${t.registrationId}, ${t.setAside}) = 0) = (${t.matchReason} is null) and num_nonnulls(${t.registrationId}, ${t.setAside}) <= 1`,
    ),
    oneOf('attendance_entry_set_aside', t.setAside, setAside),
    unique('attendance_entry_id_event').on(t.id, t.eventId),
    index('attendance_entry_registration_idx').on(t.registrationId),
  ],
);

/** Append-only. Who a row belongs to, by whom and why. The newest one counts, and the earlier ones stay. */
export const attendanceReview = pgTable(
  'attendance_review',
  {
    id: bigint('id', { mode: 'bigint' }).primaryKey().generatedAlwaysAsIdentity(),
    entryId: uuid('entry_id').notNull(),
    eventId: uuid('event_id').notNull(),
    outcome: text('outcome', { enum: reviewOutcomes }).notNull(),
    registrationId: uuid('registration_id'),
    /** What it rests on: the number of Zoom, the exact address, or a person who looked. */
    basis: text('basis', { enum: ['registrant', 'email', 'person'] }).notNull(),
    reason: text('reason').notNull(),
    /** Whoever added the report, for a match by number or address. */
    decidedBy: by('decided_by').notNull(),
    decidedAt: instant('decided_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'attendance_review_entry_fk',
      columns: [t.entryId, t.eventId],
      foreignColumns: [attendanceEntry.id, attendanceEntry.eventId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'attendance_review_registration_fk',
      columns: [t.registrationId, t.eventId],
      foreignColumns: [registration.id, registration.eventId],
    }).onDelete('restrict'),
    oneOf('attendance_review_outcome', t.outcome, reviewOutcomes),
    oneOf('attendance_review_basis', t.basis, ['registrant', 'email', 'person']),
    check(
      'attendance_review_match',
      sql`(${t.outcome} = 'matched') = (${t.registrationId} is not null) and (${t.basis} = 'person' or ${t.outcome} = 'matched')`,
    ),
    index('attendance_review_entry_idx').on(t.entryId, t.id),
  ],
);

/** Asks that someone below the minimum still gets a certificate. The approver of the list decides. */
export const eligibilityException = pgTable(
  'eligibility_exception',
  {
    id: key(),
    registrationId: uuid('registration_id').notNull(),
    eventId: uuid('event_id').notNull(),
    /** The report that it was asked for. It lapses when another report replaces that one. */
    importId: uuid('import_id').notNull(),
    reason: text('reason').notNull(),
    askedBy: by('asked_by').notNull(),
    askedAt: instant('asked_at').notNull().defaultNow(),
    withdrawnAt: instant('withdrawn_at'),
  },
  (t) => [
    uniqueIndex('eligibility_exception_one_open')
      .on(t.registrationId, t.importId)
      .where(sql`${t.withdrawnAt} is null`),
    foreignKey({
      name: 'eligibility_exception_registration_fk',
      columns: [t.registrationId, t.eventId],
      foreignColumns: [registration.id, registration.eventId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'eligibility_exception_import_fk',
      columns: [t.importId, t.eventId],
      foreignColumns: [attendanceImport.id, attendanceImport.eventId],
    }).onDelete('restrict'),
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
    /** The list that it was made for. Empty before P28. */
    batchId: uuid('batch_id').references((): AnyPgColumn => certificateBatch.id, {
      onDelete: 'restrict',
    }),
    /** Exact time, with overlaps counted once. The minutes are its whole minutes, never rounded up. */
    secondsAttended: integer('seconds_attended'),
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
      'eligibility_decision_seconds',
      sql`${t.secondsAttended} is null or (${t.secondsAttended} >= 0 and ${t.minutesAttended} = ${t.secondsAttended} / 60 and (${t.outcome} <> 'exception' or ${t.secondsAttended} > 0))`,
    ),
    unique('eligibility_decision_once').on(t.batchId, t.registrationId),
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
export const certificateBatch = pgTable(
  'certificate_batch',
  {
    id: key(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => event.id, { onDelete: 'restrict' }),
    /** The report and the rule that the list was made with. Empty only before P28. */
    importId: uuid('import_id'),
    ruleId: uuid('rule_id').references(() => attendanceRule.id, { onDelete: 'restrict' }),
    /** Empty for a list that makes no certificates. */
    templateId: uuid('template_id').references((): AnyPgColumn => certificateTemplate.id, {
      onDelete: 'restrict',
    }),
    // What someone with the authority said about credit. All or nothing, and never worked out by the portal.
    creditType: text('credit_type'),
    creditWording: text('credit_wording'),
    creditAuthority: text('credit_authority'),
    creditEvidenceId: uuid('credit_evidence_id').references(() => storedFile.id, {
      onDelete: 'restrict',
    }),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'certificate_batch_credit',
      sql`num_nonnulls(${t.creditType}, ${t.creditWording}, ${t.creditAuthority}, ${t.creditEvidenceId}) in (0, 4) and (${t.creditType} is null or ${t.templateId} is not null)`,
    ),
    foreignKey({
      name: 'certificate_batch_import_fk',
      columns: [t.importId, t.eventId],
      foreignColumns: [attendanceImport.id, attendanceImport.eventId],
    }).onDelete('restrict'),
  ],
);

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

/** One version of how a certificate looks and what it says. It never changes, and counts only once its request is approved. */
export const certificateTemplate = pgTable(
  'certificate_template',
  {
    id: key(),
    name: text('name').notNull(),
    version: integer('version').notNull(),
    title: text('title').notNull(),
    /** The words above and below the name of the person. */
    lead: text('lead').notNull(),
    statement: text('statement').notNull(),
    signatoryName: text('signatory_name'),
    signatoryRole: text('signatory_role'),
    signatureFileId: uuid('signature_file_id').references(() => storedFile.id, {
      onDelete: 'restrict',
    }),
    showMinutes: boolean('show_minutes').notNull(),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    createdBy: by('created_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('certificate_template_version').on(t.name, t.version),
    check('certificate_template_number', sql`${t.version} > 0`),
    check(
      'certificate_template_signatory',
      sql`(${t.signatoryName} is null) = (${t.signatoryRole} is null) and (${t.signatureFileId} is null or ${t.signatoryName} is not null)`,
    ),
  ],
);

/** Never deleted. A wrong certificate is revoked, and its replacement points back to it. */
export const certificate = pgTable(
  'certificate',
  {
    id: key(),
    number: text('number').notNull().unique(),
    registrationId: uuid('registration_id').notNull(),
    batchItemId: uuid('batch_item_id').notNull(),
    recipientName: text('recipient_name').notNull(),
    issuedAt: instant('issued_at').notNull().defaultNow(),
    // What it says, kept with it. Empty only for rows from before P29.
    templateId: uuid('template_id').references(() => certificateTemplate.id, {
      onDelete: 'restrict',
    }),
    eventTitle: text('event_title'),
    startsAt: instant('starts_at'),
    endsAt: instant('ends_at'),
    minutesAttended: integer('minutes_attended'),
    creditType: text('credit_type'),
    creditWording: text('credit_wording'),
    /** Whether the PDF was made. */
    status: text('status', { enum: ['waiting', 'ready', 'failed'] })
      .notNull()
      .default('waiting'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    fileId: uuid('file_id').references(() => storedFile.id, { onDelete: 'restrict' }),
    replacesCertificateId: uuid('replaces_certificate_id')
      .unique()
      .references((): AnyPgColumn => certificate.id, { onDelete: 'restrict' }),
    revokedAt: instant('revoked_at'),
    revokedBy: by('revoked_by'),
    revokeReason: text('revoke_reason'),
  },
  (t) => [
    // A correction uses the same place on the approved list.
    uniqueIndex('certificate_first')
      .on(t.batchItemId)
      .where(sql`${t.replacesCertificateId} is null`),
    oneOf('certificate_status', t.status, ['waiting', 'ready', 'failed']),
    check('certificate_document', sql`(${t.status} = 'ready') = (${t.fileId} is not null)`),
    check(
      'certificate_content',
      sql`num_nonnulls(${t.templateId}, ${t.eventTitle}, ${t.startsAt}, ${t.endsAt}) in (0, 4) and (${t.creditType} is null) = (${t.creditWording} is null)`,
    ),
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

/** Asks to correct or withdraw a certificate. An approved correction makes a new one that points back to the old. */
export const certificateChange = pgTable(
  'certificate_change',
  {
    id: key(),
    certificateId: uuid('certificate_id')
      .notNull()
      .references(() => certificate.id, { onDelete: 'restrict' }),
    kind: text('kind', { enum: ['correct', 'withdraw'] }).notNull(),
    recipientName: text('recipient_name'),
    templateId: uuid('template_id').references(() => certificateTemplate.id, {
      onDelete: 'restrict',
    }),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    createdBy: by('created_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('certificate_change_certificate_idx').on(t.certificateId),
    oneOf('certificate_change_kind', t.kind, ['correct', 'withdraw']),
    check(
      'certificate_change_content',
      sql`num_nonnulls(${t.recipientName}, ${t.templateId}) = case ${t.kind} when 'correct' then 2 else 0 end`,
    ),
  ],
);
