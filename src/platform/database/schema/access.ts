import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { roles } from '../../permissions/roles';
import { createdAt, instant, oneOf, updatedAt } from './columns';

// Tables required by Better Auth. Property names must match its field names.
export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('user_email_unique').on(sql`lower(${t.email})`)],
);

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: instant('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    // Set only by the server after a correct code, and after a password (with a code if it is on).
    mfaVerifiedAt: instant('mfa_verified_at'),
    reauthenticatedAt: instant('reauthenticated_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: instant('access_token_expires_at'),
    refreshTokenExpiresAt: instant('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('account_user_id_idx').on(t.userId),
    uniqueIndex('account_provider_unique').on(t.providerId, t.accountId),
  ],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: instant('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);

export const twoFactor = pgTable(
  'two_factor',
  {
    id: text('id').primaryKey(),
    secret: text('secret').notNull(),
    backupCodes: text('backup_codes').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    verified: boolean('verified').default(true),
    failedVerificationCount: integer('failed_verification_count').default(0),
    lockedUntil: instant('locked_until'),
  },
  (t) => [
    index('two_factor_user_id_idx').on(t.userId),
    index('two_factor_secret_idx').on(t.secret),
  ],
);

export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

/** Role history. Roles are ended by setting revoked_at, never by deleting the row. */
export const roleAssignment = pgTable(
  'role_assignment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    role: text('role', { enum: roles }).notNull(),
    startsAt: instant('starts_at').notNull().defaultNow(),
    endsAt: instant('ends_at'),
    grantedBy: text('granted_by').references(() => user.id, { onDelete: 'restrict' }),
    grantReason: text('grant_reason').notNull(),
    revokedAt: instant('revoked_at'),
    revokedBy: text('revoked_by').references(() => user.id, { onDelete: 'restrict' }),
    revokeReason: text('revoke_reason'),
    // The other officer looks at each immediate removal afterwards.
    removalReviewedAt: instant('removal_reviewed_at'),
    removalReviewedBy: text('removal_reviewed_by').references(() => user.id, {
      onDelete: 'restrict',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('role_assignment_one_open')
      .on(t.userId, t.role)
      .where(sql`${t.revokedAt} is null`),
    check(
      'role_assignment_known_role',
      sql`${t.role} in (${sql.raw(roles.map((r) => `'${r}'`).join(', '))})`,
    ),
    check('role_assignment_period', sql`${t.endsAt} is null or ${t.endsAt} > ${t.startsAt}`),
    check(
      'role_assignment_revoke_reason',
      sql`${t.revokedAt} is null or ${t.revokeReason} is not null`,
    ),
    check(
      'role_assignment_removal_review',
      sql`num_nonnulls(${t.removalReviewedAt}, ${t.removalReviewedBy}) in (0, 2) and (${t.removalReviewedBy} is null or (${t.revokedAt} is not null and ${t.removalReviewedBy} not in (${t.userId}, ${t.revokedBy})))`,
    ),
  ],
);

/**
 * Append-only: a trigger rejects update, delete and truncate for every role.
 * Actor and target ids are plain text so history never depends on other rows.
 */
export const auditEvent = pgTable(
  'audit_event',
  {
    id: bigint('id', { mode: 'bigint' }).primaryKey().generatedAlwaysAsIdentity(),
    occurredAt: instant('occurred_at').notNull().defaultNow(),
    actorId: text('actor_id'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    reason: text('reason'),
    metadata: jsonb('metadata').$type<Record<string, string | number | boolean | null>>(),
  },
  (t) => [
    index('audit_event_target_idx').on(t.targetType, t.targetId),
    index('audit_event_actor_idx').on(t.actorId, t.occurredAt),
  ],
);

export const environments = ['development', 'test', 'staging', 'production'] as const;

/**
 * One row that says which environment this database belongs to. The first migration run writes it, and nobody can
 * change it. The portal, the worker and the next migration refuse a database of another environment, so a restored
 * copy of production cannot send emails or take payments by mistake.
 */
export const environmentMark = pgTable(
  'environment_mark',
  {
    only: boolean('only').primaryKey().default(true),
    name: text('name', { enum: environments }).notNull(),
    markedAt: instant('marked_at').notNull().defaultNow(),
  },
  (t) => [
    check('environment_mark_one', sql`${t.only}`),
    oneOf('environment_mark_name', t.name, environments),
  ],
);
