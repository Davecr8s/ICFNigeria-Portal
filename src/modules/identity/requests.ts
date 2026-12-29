import { and, eq, gt, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { credentials, globalKey, nameField } from '@/modules/membership';
import {
  emailAddress,
  findAccount,
  isUsableAddress,
  startEmailChange,
} from '@/platform/auth/email-change';
import { withinLimit } from '@/platform/auth/limits';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  affiliationClaim,
  applicationEvidence,
  approvalDecision,
  approvalRequest,
  chapterStatusChange,
  chapterStatuses,
  globalStatusCheck,
  member,
  memberMerge,
  memberProfile,
  memberRequest,
  memberRequestKinds,
  mergeBases,
  roleAssignment,
  storedFile,
  user,
  verifiedCredential,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import {
  needsMfa,
  recentlyConfirmed,
  type Actor,
  type Permission,
} from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { decideOwnInStanding } from '@/platform/permissions/standing';
import { IdentityError } from './errors';
import { oversightOpen } from './oversight-mode';
import { cancelOpenInvites, createInvite, invitationProblem } from './invites';
import {
  endingSteps,
  mergeHolds,
  refusedStep,
  statusFromEvidence,
  type MergeSide,
  type RequestKind,
} from './rules';
import {
  audit,
  authorise,
  claimsOf,
  giveMemberRole,
  invitationsOpen,
  holdersOf,
  isUniqueViolation,
  latestFinding,
  lockIdentity,
  lockMember,
  mergesOf,
  openCredentials,
  openGlobalId,
  parse,
  reason,
  today,
  type MemberRow,
} from './shared';

export type MemberRequestRow = typeof memberRequest.$inferSelect;

export const statusChangesOpen = () => getEnv().STATUS_CHANGES_MODE === 'open';

/** DRAFT until D15 and D28 are answered. The database repeats the last column. */
const rules: Record<RequestKind, { prepare: Permission; approve: Permission; actingRole: Role }> = {
  global_id: {
    prepare: 'identity:prepare',
    approve: 'identity:approve',
    actingRole: 'membership_director',
  },
  global_id_end: {
    prepare: 'identity:prepare',
    approve: 'identity:approve',
    actingRole: 'membership_director',
  },
  credential: {
    prepare: 'identity:prepare',
    approve: 'identity:approve',
    actingRole: 'membership_director',
  },
  merge: {
    prepare: 'identity:prepare',
    approve: 'identity:approve',
    actingRole: 'membership_director',
  },
  link_account: {
    prepare: 'identity:prepare',
    approve: 'identity:approve',
    actingRole: 'membership_director',
  },
  recover_email: {
    prepare: 'identity:prepare',
    approve: 'identity:approve',
    actingRole: 'membership_director',
  },
  chapter_status: {
    prepare: 'chapter_status:request',
    approve: 'chapter_status:approve',
    actingRole: 'president',
  },
  full_name: {
    prepare: 'identity:prepare',
    approve: 'identity:approve',
    actingRole: 'membership_director',
  },
};
export const ruleFor = (kind: RequestKind) => rules[kind];

const optionalDay = z
  .union([z.literal(''), z.iso.date()])
  .optional()
  .transform((value) => value || null);
const optionalFile = z
  .union([z.literal(''), z.uuid()])
  .optional()
  .transform((value) => value || null);
const common = { reason, file: optionalFile };
/** The day on a certificate or report: never in the future, so nobody can vouch for a day that has not come. */
const pastDay = z.iso.date().refine((day) => day >= '2000-01-01' && day <= today());

const globalIdInput = z.object({
  ...common,
  value: z
    .string()
    .transform(globalKey)
    .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9-]{0,39}$/)),
  validUntil: optionalDay,
  evidenceOn: pastDay,
});
const credentialInput = z.object({
  ...common,
  value: z.enum(Object.keys(credentials) as (keyof typeof credentials)[]),
  validUntil: optionalDay,
});
const inputs = {
  global_id: globalIdInput,
  global_id_end: z.object(common),
  credential: credentialInput,
  merge: z.object({
    ...common,
    other: z.string().trim().min(4).max(60),
    basis: z.enum(mergeBases),
  }),
  link_account: z.object({ ...common, value: emailAddress }),
  recover_email: z.object({ ...common, value: emailAddress }),
  chapter_status: z.object({ ...common, value: z.enum(chapterStatuses) }),
  full_name: z.object({ ...common, value: nameField }),
} as const;

type Details = Pick<
  typeof memberRequest.$inferInsert,
  'value' | 'oldValue' | 'validUntil' | 'evidenceOn' | 'basis' | 'otherMemberId' | 'evidenceFileId'
>;

function readKind(input: unknown): RequestKind {
  const { kind } = parse(z.looseObject({ kind: z.string() }), input);
  // A tier follows from approved rules and a fee schedule, which do not exist yet (D02).
  if (kind === 'tier') throw new IdentityError('tier_not_open');
  const known = memberRequestKinds.find((name) => name === kind);
  if (!known) throw new IdentityError('invalid_input');
  return known;
}

/** Membership asks for a protected change to someone's record. Nothing changes until another person approves. */
export async function requestMemberChange(
  db: Database,
  actor: Actor,
  input: unknown,
): Promise<string> {
  const kind = readKind(input);
  authorise(actor, rules[kind].prepare);
  if (kind === 'chapter_status' && !statusChangesOpen()) throw new IdentityError('closed');
  if (kind === 'link_account' && !invitationsOpen()) throw new IdentityError('invitations_closed');
  const { member: memberId } = parse(z.looseObject({ member: z.uuid() }), input);
  return run(db, actor, kind, input, async (tx) => {
    const row = await lockMember(tx, memberId);
    if (row.userId === actor.userId) throw new IdentityError('own_record');
    return row;
  });
}

/**
 * The super admin asks to suspend or to close a membership (decision 53). The President decides, as for the Membership
 * Director. No document: they cannot open Membership's, and add none.
 */
export async function requestMembershipEnd(
  db: Database,
  actor: Actor,
  input: unknown,
): Promise<string> {
  authorise(actor, 'member_record:request_end');
  if (!oversightOpen() || !statusChangesOpen()) throw new IdentityError('closed');
  const data = parse(z.object({ member: z.uuid(), value: z.enum(endingSteps), reason }), input);
  return run(db, actor, 'chapter_status', data, async (tx) => {
    const row = await lockMember(tx, data.member);
    if (row.userId === actor.userId) throw new IdentityError('own_record');
    return row;
  });
}

const ownKinds: readonly RequestKind[] = ['global_id', 'credential', 'full_name'];

/** A member asks to change their own Global ID, credential or name, with a document. */
export async function requestOwnChange(
  db: Database,
  actor: Actor,
  input: unknown,
): Promise<string> {
  const kind = readKind(input);
  if (!ownKinds.includes(kind)) throw new IdentityError('not_allowed');
  if ((await decideOwnInStanding(db, actor, 'own_profile:request', actor.userId)) !== 'allowed')
    throw new IdentityError('not_allowed');
  if (!(await withinLimit(db, 'saveRequest', actor.userId))) throw new IdentityError('too_many');
  return run(
    db,
    actor,
    kind,
    input,
    async (tx) => {
      const [own] = await tx
        .select({ id: member.id })
        .from(member)
        .where(eq(member.userId, actor.userId));
      if (!own) throw new IdentityError('not_found');
      return lockMember(tx, own.id);
    },
    true,
  );
}

async function run(
  db: Database,
  actor: Actor,
  kind: RequestKind,
  input: unknown,
  find: (tx: Transaction) => Promise<MemberRow>,
  byMember = false,
): Promise<string> {
  const base = parse(z.object(common), input);
  if (byMember && !base.file) throw new IdentityError('invalid_file');
  try {
    return await db.transaction(async (tx) => {
      await lockIdentity(tx);
      const row = await find(tx);
      if ((await mergesOf(tx, row.id)).joinedTo) throw new IdentityError('not_possible');
      const details = await readDetails(tx, actor, kind, row, input);
      if (base.file) await checkFile(tx, actor, base.file);
      const [approval] = await tx
        .insert(approvalRequest)
        .values({
          kind: 'member_change',
          requiredApprovals: 1,
          requestedBy: actor.userId,
          reason: base.reason,
        })
        .returning({ id: approvalRequest.id });
      const [request] = await tx
        .insert(memberRequest)
        .values({
          ...details,
          kind,
          memberId: row.id,
          evidenceFileId: base.file,
          approvalRequestId: approval!.id,
        })
        .returning();
      const holds = await holdsFor(tx, request!);
      await audit(tx, actor.userId, row.id, 'member_request.opened', {
        reason: base.reason,
        metadata: { request: request!.id, kind, held: holds.join(' ') || null },
      });
      for (const to of await holdersOf(tx, rules[kind].actingRole))
        if (to !== actor.userId)
          await queueMessage(tx, {
            kind: 'member.request_waiting',
            to,
            about: ['member_request', request!.id],
            key: request!.id,
          });
      return request!.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new IdentityError('already_requested');
    throw error;
  }
}

async function readDetails(
  tx: Transaction,
  actor: Actor,
  kind: RequestKind,
  row: MemberRow,
  input: unknown,
): Promise<Details> {
  switch (kind) {
    case 'global_id': {
      const { value, validUntil, evidenceOn } = parse(inputs.global_id, input);
      const current = await openGlobalId(tx, row.id);
      return { value, validUntil, evidenceOn, oldValue: current?.globalId ?? null };
    }
    case 'global_id_end': {
      const current = await openGlobalId(tx, row.id);
      if (!current) throw new IdentityError('nothing_to_change');
      return { oldValue: current.globalId };
    }
    case 'credential': {
      const { value, validUntil } = parse(inputs.credential, input);
      const oldValue = credentialText(await openCredentials(tx, row.id));
      if (value === 'none' && !oldValue) throw new IdentityError('nothing_to_change');
      return { value, validUntil: value === 'none' ? null : validUntil, oldValue };
    }
    case 'merge': {
      const { other: number, basis } = parse(inputs.merge, input);
      const other = await findByNumber(tx, number);
      if (other === row.id) throw new IdentityError('invalid_input');
      const duplicate = await lockMember(tx, other);
      if (duplicate.userId === actor.userId) throw new IdentityError('own_record');
      return { otherMemberId: other, basis };
    }
    case 'link_account': {
      const { value } = parse(inputs.link_account, input);
      if (!isUsableAddress(value)) throw new IdentityError('invalid_input');
      if (row.userId) throw new IdentityError('has_account');
      if ((await findAccount(tx, value))?.id === actor.userId)
        throw new IdentityError('own_record');
      return { value };
    }
    case 'recover_email': {
      const { value } = parse(inputs.recover_email, input);
      if (!isUsableAddress(value)) throw new IdentityError('invalid_input');
      const email = row.userId && (await emailOf(tx, row.userId));
      if (!email) throw new IdentityError('not_possible');
      if (email.toLowerCase() === value) throw new IdentityError('nothing_to_change');
      return { value, oldValue: email };
    }
    case 'chapter_status': {
      const { value } = parse(inputs.chapter_status, input);
      const refused = refusedStep(row.chapterStatus, value);
      if (refused) throw new IdentityError(refused);
      return { value, oldValue: row.chapterStatus };
    }
    case 'full_name': {
      const { value } = parse(inputs.full_name, input);
      if (value === row.fullName) throw new IdentityError('nothing_to_change');
      return { value, oldValue: row.fullName };
    }
  }
}

/** A Chapter ID, or the record number shown for someone without one. It must point to one record only. */
async function findByNumber(tx: Transaction, number: string): Promise<string> {
  const start = number.replace(/[\\%_]/g, '\\$&').toLowerCase();
  const found = await tx
    .select({ id: member.id })
    .from(member)
    .where(
      or(
        eq(sql`lower(${member.chapterId})`, number.toLowerCase()),
        number.length >= 8 ? sql`"member"."id"::text like ${`${start}%`}` : undefined,
      ),
    )
    .limit(2);
  if (found.length !== 1) throw new IdentityError('not_found');
  return found[0]!.id;
}
const credentialText = (rows: { credential: string }[]) =>
  rows
    .map((row) => row.credential)
    .sort()
    .join(', ') || null;
const emailOf = async (db: Executor, userId: string) =>
  (await db.select({ email: user.email }).from(user).where(eq(user.id, userId)))[0]?.email;

/** A file this person added for this purpose, and has not used for anything else. */
async function checkFile(tx: Transaction, actor: Actor, id: string) {
  const [file] = await tx
    .select({ id: storedFile.id })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.id, id),
        eq(storedFile.kind, 'credential'),
        eq(storedFile.uploadedBy, actor.userId),
        ne(storedFile.scanStatus, 'rejected'),
        isNull(storedFile.removedAt),
      ),
    );
  const used =
    (await tx.$count(memberRequest, eq(memberRequest.evidenceFileId, id))) +
    (await tx.$count(applicationEvidence, eq(applicationEvidence.fileId, id)));
  if (!file || used) throw new IdentityError('invalid_file');
}

/** What keeps a request from being approved now. Worked out each time, so it can never be out of date. */
export async function holdsFor(db: Executor, request: MemberRequestRow): Promise<string[]> {
  const [row] = await db.select().from(member).where(eq(member.id, request.memberId));
  const merges = await mergesOf(db, request.memberId);
  const holds: string[] = [];
  if (request.kind !== 'merge' && merges.joinedTo) return ['already_joined'];

  const [asked] = await db
    .select({ by: approvalRequest.requestedBy })
    .from(approvalRequest)
    .where(eq(approvalRequest.id, request.approvalRequestId));
  const held = await getActiveRoles(db, asked!.by);
  const staff: Role[] =
    request.kind === 'chapter_status'
      ? [
          'membership_director',
          // The super admin may ask for these two and nothing else.
          ...(endingSteps.some((step) => step === request.value) ? (['it_admin'] as const) : []),
        ]
      : ['membership_director', 'membership_support'];
  if (asked!.by !== row!.userId && !held.some((role) => staff.includes(role)))
    holds.push('requester_left');

  if (request.evidenceFileId) {
    const [file] = await db
      .select()
      .from(storedFile)
      .where(eq(storedFile.id, request.evidenceFileId));
    if (file!.removedAt || file!.scanStatus === 'rejected') holds.push('file_refused');
    else if (file!.scanStatus !== 'clean') holds.push('file_not_ready');
  }

  switch (request.kind) {
    case 'global_id': {
      const current = await openGlobalId(db, request.memberId);
      if ((current?.globalId ?? null) !== request.oldValue) holds.push('changed_since');
      const [other] = await db
        .select({ id: verifiedGlobalId.memberId })
        .from(verifiedGlobalId)
        .where(
          and(
            eq(verifiedGlobalId.globalId, request.value!),
            isNull(verifiedGlobalId.endedAt),
            ne(verifiedGlobalId.memberId, request.memberId),
          ),
        );
      if (other) holds.push('global_id_elsewhere');
      const latest = await latestFinding(db, request.memberId);
      if (current?.globalId === request.value && (latest?.reportDate ?? '') > request.evidenceOn!)
        holds.push('newer_known');
      break;
    }
    case 'global_id_end':
      if ((await openGlobalId(db, request.memberId))?.globalId !== request.oldValue)
        holds.push('changed_since');
      break;
    case 'credential':
      if (credentialText(await openCredentials(db, request.memberId)) !== request.oldValue)
        holds.push('changed_since');
      break;
    case 'merge':
      holds.push(
        ...mergeHolds(
          await sideOf(db, request.memberId),
          await sideOf(db, request.otherMemberId!),
          request.basis,
          request.evidenceFileId !== null,
        ),
      );
      break;
    case 'link_account': {
      const account = await findAccount(db, request.value!);
      if (!account) holds.push('no_such_account');
      const problem = await invitationProblem(db, row!, account?.id);
      if (problem) holds.push(problem);
      if (account?.id === asked!.by) holds.push('own_account');
      break;
    }
    case 'recover_email': {
      const email = row!.userId && (await emailOf(db, row!.userId));
      if (!email || email !== request.oldValue) holds.push('changed_since');
      if (row!.userId && (await hasStaffRole(db, row!.userId))) holds.push('staff_account');
      if (await findAccount(db, request.value!)) holds.push('email_in_use');
      break;
    }
    case 'chapter_status':
      if (row!.chapterStatus !== request.oldValue) holds.push('changed_since');
      break;
    case 'full_name':
      if (row!.fullName !== request.oldValue) holds.push('changed_since');
  }
  return holds;
}

/** Now or later: an approved role that has not started counts too. */
async function hasStaffRole(db: Executor, userId: string) {
  const rows = await db
    .select({ role: roleAssignment.role })
    .from(roleAssignment)
    .where(
      and(
        eq(roleAssignment.userId, userId),
        isNull(roleAssignment.revokedAt),
        or(isNull(roleAssignment.endsAt), gt(roleAssignment.endsAt, sql`now()`)),
      ),
    );
  return rows.some(({ role }) => needsMfa(role));
}

async function sideOf(db: Executor, id: string): Promise<MergeSide> {
  const [row] = await db.select().from(member).where(eq(member.id, id));
  const merges = await mergesOf(db, id);
  return {
    chapterId: row!.chapterId,
    chapterStatus: row!.chapterStatus,
    userId: row!.userId,
    verifiedGlobalId: (await openGlobalId(db, id))?.globalId ?? null,
    claimedGlobalIds: (await claimsOf(db, id)).map((claim) => claim.globalId),
    joined: merges.joinedTo !== null,
    hasJoined: merges.joinedHere.length > 0,
  };
}

async function openRequest(tx: Transaction, id: string) {
  const [found] = await tx
    .select({ request: memberRequest, approval: approvalRequest })
    .from(memberRequest)
    .innerJoin(approvalRequest, eq(approvalRequest.id, memberRequest.approvalRequestId))
    .where(eq(memberRequest.id, id));
  if (!found || found.request.settledAt) throw new IdentityError('not_open');
  return found;
}

class Held extends Error {
  constructor(
    readonly memberId: string,
    readonly holds: string[],
  ) {
    super('held');
  }
}

/** Approves or returns a request. Never by the person who asked, and never about the approver's own record. */
export async function decideMemberRequest(db: Database, actor: Actor, input: unknown) {
  const data = parse(
    z.object({ request: z.uuid(), decision: z.enum(['approved', 'returned']), reason }),
    input,
  );
  if (![rules.global_id, rules.chapter_status].some(({ approve }) => can(actor, approve)))
    throw new IdentityError('not_allowed');
  if (!recentlyConfirmed(actor)) throw new IdentityError('confirmation_needed');
  try {
    await db.transaction(async (tx) => {
      await lockIdentity(tx);
      const { request, approval } = await openRequest(tx, data.request);
      const rule = rules[request.kind];
      authorise(actor, rule.approve);
      // The role may have been taken away while this waited.
      if (!(await getActiveRoles(tx, actor.userId)).includes(rule.actingRole))
        throw new IdentityError('not_allowed');
      if (approval.requestedBy === actor.userId) throw new IdentityError('own_request');
      // Always in the same order, so that nothing waits for something that waits for it.
      const ids = [
        request.memberId,
        ...(request.otherMemberId ? [request.otherMemberId] : []),
      ].sort();
      const rows = new Map<string, MemberRow>();
      for (const id of ids) rows.set(id, await lockMember(tx, id));
      if ([...rows.values()].some((row) => row.userId === actor.userId))
        throw new IdentityError('own_record');
      const row = rows.get(request.memberId)!;

      if (data.decision === 'approved') {
        if (request.kind === 'chapter_status' && !statusChangesOpen())
          throw new IdentityError('closed');
        const holds = await holdsFor(tx, request);
        if (holds.length) throw new Held(row.id, holds);
      }
      await tx.insert(approvalDecision).values({
        requestId: approval.id,
        decidedBy: actor.userId,
        actingRole: rule.actingRole,
        decision: data.decision,
        reason: data.reason,
      });
      const metadata: Record<string, string | boolean | null> = {
        request: request.id,
        kind: request.kind,
      };
      if (data.decision === 'approved')
        Object.assign(
          metadata,
          await apply(tx, actor, request, row, rows.get(request.otherMemberId ?? ''), data.reason),
        );
      const now = new Date();
      await tx
        .update(memberRequest)
        .set({ settledAt: now, ...(data.decision === 'approved' && { appliedAt: now }) })
        .where(eq(memberRequest.id, request.id));
      await audit(tx, actor.userId, row.id, `member_request.${data.decision}`, {
        reason: data.reason,
        metadata,
      });
      if (row.userId && approval.requestedBy === row.userId)
        await queueMessage(tx, {
          kind: 'member.request_decided',
          to: row.userId,
          about: ['member_request', request.id],
          key: request.id,
        });
    });
  } catch (error) {
    if (error instanceof Held) {
      // Outside the undone transaction, so that the attempt itself is on record.
      await audit(db, actor.userId, error.memberId, 'member_request.held', {
        reason: data.reason,
        metadata: { request: data.request, held: error.holds.join(' ') },
      });
      throw new IdentityError('held');
    }
    // Something outside this lock, such as an import, took the same ID or address first.
    if (isUniqueViolation(error)) throw new IdentityError('changed');
    throw error;
  }
}
const can = (actor: Actor, permission: Permission) => {
  try {
    authorise(actor, permission);
    return true;
  } catch {
    return false;
  }
};

/** Takes back a request that nobody has decided. Only the person who made it. */
export async function withdrawMemberRequest(db: Database, actor: Actor, input: unknown) {
  const data = parse(z.object({ request: z.uuid() }), input);
  await db.transaction(async (tx) => {
    await lockIdentity(tx);
    const { request, approval } = await openRequest(tx, data.request);
    if (approval.requestedBy !== actor.userId) throw new IdentityError('not_allowed');
    const now = new Date();
    await tx
      .update(approvalRequest)
      .set({ withdrawnAt: now })
      .where(eq(approvalRequest.id, approval.id));
    await tx.update(memberRequest).set({ settledAt: now }).where(eq(memberRequest.id, request.id));
    await audit(tx, actor.userId, request.memberId, 'member_request.withdrawn', {
      metadata: { request: request.id, kind: request.kind },
    });
  });
}

/** Makes the approved change. Returns what the audit history should say about it. */
async function apply(
  tx: Transaction,
  actor: Actor,
  request: MemberRequestRow,
  row: MemberRow,
  duplicate: MemberRow | undefined,
  why: string,
): Promise<Record<string, string | boolean | null>> {
  const evidence = {
    evidence: `Request ${request.id.slice(0, 8).toUpperCase()}. ${why}`,
    evidenceFileId: request.evidenceFileId,
    verifiedBy: actor.userId,
  };
  switch (request.kind) {
    case 'global_id': {
      const current = await openGlobalId(tx, row.id);
      const value = request.value!;
      if (current?.globalId !== value) {
        if (current) await endGlobalId(tx, current.id, why);
        await tx
          .insert(verifiedGlobalId)
          .values({ ...evidence, memberId: row.id, globalId: value });
      }
      await tx.insert(globalStatusCheck).values({
        memberId: row.id,
        status: statusFromEvidence(request.validUntil, request.evidenceOn!),
        validUntil: request.validUntil,
        source: 'Evidence reviewed by Membership',
        reportDate: request.evidenceOn,
        recordedBy: actor.userId,
        recordedAt: new Date(),
      });
      return { replaced: current !== undefined && current.globalId !== value };
    }
    case 'global_id_end': {
      await endGlobalId(tx, (await openGlobalId(tx, row.id))!.id, why);
      await tx.insert(globalStatusCheck).values({
        memberId: row.id,
        status: 'not_claimed',
        source: 'Link removed by Membership',
        recordedBy: actor.userId,
        recordedAt: new Date(),
      });
      return {};
    }
    case 'credential':
      for (const open of await openCredentials(tx, row.id)) await endCredential(tx, open.id, why);
      if (request.value !== 'none')
        await tx.insert(verifiedCredential).values({
          ...evidence,
          memberId: row.id,
          credential: request.value!,
          validUntil: request.validUntil,
        });
      return {};
    case 'merge':
      return join(tx, actor, request, row, duplicate!, why);
    case 'link_account': {
      const account = await findAccount(tx, request.value!);
      await createInvite(tx, actor, row, account!.id, why, request.id);
      return {};
    }
    case 'recover_email': {
      const id = await startEmailChange(
        tx,
        { id: row.userId!, email: request.oldValue! },
        request.value!,
        request.id,
      );
      await queueMessage(tx, {
        kind: 'email.recovery_started',
        to: row.userId!,
        about: ['email_change', id],
        key: id,
      });
      return {};
    }
    case 'chapter_status':
      await tx.insert(chapterStatusChange).values({
        memberId: row.id,
        fromStatus: row.chapterStatus,
        toStatus: request.value as MemberRow['chapterStatus'],
        reason: why,
        actorId: actor.userId,
        requestId: request.id,
        changedAt: new Date(),
      });
      if (row.userId)
        await queueMessage(tx, {
          kind: 'member.status_changed',
          to: row.userId,
          about: ['member', row.id],
          key: request.id,
        });
      return { from: row.chapterStatus, to: request.value };
    case 'full_name':
      await tx
        .update(member)
        .set({ fullName: request.value!, updatedAt: new Date() })
        .where(eq(member.id, row.id));
      // The account shows the same name.
      if (row.userId)
        await tx
          .update(user)
          .set({ name: request.value!, updatedAt: new Date() })
          .where(eq(user.id, row.userId));
      return {};
  }
}

const endGlobalId = (tx: Transaction, id: string, why: string) =>
  tx
    .update(verifiedGlobalId)
    .set({ endedAt: new Date(), endReason: why })
    .where(eq(verifiedGlobalId.id, id));
const endCredential = (tx: Transaction, id: string, why: string) =>
  tx
    .update(verifiedCredential)
    .set({ endedAt: new Date(), endReason: why })
    .where(eq(verifiedCredential.id, id));

/**
 * Joins a duplicate to the record that stays. Facts on the kept record win: only what it lacks is copied.
 * Invoices, payments, terms and history stay on the duplicate and are read through the link.
 */
async function join(
  tx: Transaction,
  actor: Actor,
  request: MemberRequestRow,
  kept: MemberRow,
  duplicate: MemberRow,
  why: string,
) {
  const accountMoved = duplicate.userId !== null;
  // Copied first: nothing more may be written to the duplicate once it is joined.
  const globalId = await openGlobalId(tx, duplicate.id);
  const spareCredentials = await openCredentials(tx, duplicate.id);
  const finding = await latestFinding(tx, duplicate.id);
  await tx.insert(memberMerge).values({
    requestId: request.id,
    memberId: kept.id,
    duplicateMemberId: duplicate.id,
    accountMoved,
  });
  await tx.insert(chapterStatusChange).values({
    memberId: duplicate.id,
    fromStatus: 'pending',
    toStatus: 'closed',
    reason: `Joined to ${kept.chapterId ?? 'another record'}: ${why}`,
    actorId: actor.userId,
    changedAt: new Date(),
  });
  if (accountMoved) {
    await cancelOpenInvites(tx, kept.id);
    await tx.update(member).set({ userId: null }).where(eq(member.id, duplicate.id));
    await tx
      .update(member)
      .set({ userId: duplicate.userId, updatedAt: new Date() })
      .where(eq(member.id, kept.id));
    // A new applicant's own record opens after payment (P18). A record that has a Chapter ID opens now.
    if (kept.chapterId)
      await giveMemberRole(
        tx,
        actor.userId,
        duplicate.userId!,
        'Joined to an existing member record',
      );
  }
  if (!kept.contactEmail && duplicate.contactEmail)
    await tx
      .update(member)
      .set({ contactEmail: duplicate.contactEmail })
      .where(eq(member.id, kept.id));

  const verified = {
    memberId: kept.id,
    evidence: `Joined record ${duplicate.id.slice(0, 8).toUpperCase()}. ${why}`,
    verifiedBy: actor.userId,
  };
  if (globalId) {
    await endGlobalId(tx, globalId.id, 'Moved to the record that was kept');
    if (!(await openGlobalId(tx, kept.id))) {
      await tx.insert(verifiedGlobalId).values({
        ...verified,
        globalId: globalId.globalId,
        evidenceFileId: globalId.evidenceFileId,
      });
      if (finding)
        await tx.insert(globalStatusCheck).values({
          memberId: kept.id,
          status: finding.status,
          validUntil: finding.validUntil,
          reportDate: finding.reportDate,
          source: `${finding.source} (from the joined record)`,
          recordedBy: actor.userId,
          recordedAt: new Date(),
        });
    }
  }
  const has = (await openCredentials(tx, kept.id)).length > 0;
  for (const spare of spareCredentials) {
    await endCredential(tx, spare.id, 'Moved to the record that was kept');
    if (!has)
      await tx.insert(verifiedCredential).values({
        ...verified,
        credential: spare.credential,
        validUntil: spare.validUntil,
        evidenceFileId: spare.evidenceFileId,
      });
  }
  // Claims stay claims. Copied so that later imports still find this person by them.
  const claims = await claimsOf(tx, duplicate.id);
  if (claims.length)
    await tx.insert(affiliationClaim).values(
      claims.map(({ globalId: id, credential, validUntil, submittedBy }) => ({
        memberId: kept.id,
        globalId: id,
        credential,
        validUntil,
        submittedBy,
      })),
    );
  const [profile] = await tx
    .select()
    .from(memberProfile)
    .where(eq(memberProfile.memberId, duplicate.id));
  if (profile)
    await tx
      .insert(memberProfile)
      .values({ ...profile, memberId: kept.id })
      .onConflictDoNothing();
  return { duplicate: duplicate.id, accountMoved };
}
