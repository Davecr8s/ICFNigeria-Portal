import { createHmac, timingSafeEqual } from 'node:crypto';
import { and, eq, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '../audit/record';
import { getEnv } from '../config/env';
import type { Database, Executor } from '../database/client';
import {
  allocation,
  adjustment,
  approvalRequest,
  application,
  attendanceImport,
  applicationEvidence,
  bankStatement,
  certificate,
  certificateBatch,
  certificateTemplate,
  differenceExplanation,
  event,
  eventChange,
  exceptionClosure,
  importBatch,
  invoice,
  member,
  memberProfile,
  memberRequest,
  memberResource,
  minutesAttachment,
  minutesVersion,
  paymentMatch,
  paymentMatchEvidence,
  receipt,
  registration,
  roleHandover,
  settlement,
  storedFile,
  transferEvidence,
  verifiedCredential,
  verifiedGlobalId,
  websitePicture,
} from '../database/schema';
import {
  decide,
  decideOwn,
  type Actor,
  type Decision,
  type Permission,
} from '../permissions/policy';
import { decideOwnInStanding, memberOwner } from '../permissions/standing';
import { createStorage, type PrivateStorage } from '../storage/storage';
import { kindRules, type FileKind } from './kinds';
import { sha256 } from './upload';

type Owner = { ownerId: string | null };
type Link = {
  /** The records of this sort that use the file. */
  find: (db: Executor, fileId: string) => Promise<Owner[]>;
  /** What the owner of the record needs. */
  own?: Permission;
  /** Members read it although it is nobody's own. Their Chapter status must open it too. */
  shared?: { permission: Permission; when: (db: Executor, fileId: string) => Promise<boolean> };
  /** What a member of staff needs. */
  staff: Permission;
};

/** Meetings that use a file, as the minutes or as an attachment, under one condition. */
const inMinutes =
  (which: SQL, paper?: SQL): Link['find'] =>
  async (db, id) => {
    const used = await db
      .select({ id: minutesVersion.id })
      .from(minutesVersion)
      .leftJoin(
        minutesAttachment,
        and(eq(minutesAttachment.minutesVersionId, minutesVersion.id), paper),
      )
      .where(and(or(eq(minutesVersion.fileId, id), eq(minutesAttachment.fileId, id)), which));
    return used.length ? [{ ownerId: null }] : [];
  };

/** The whole list of who may open what. A file linked to anything else opens for nobody. */
const links: Readonly<Record<FileKind, readonly Link[]>> = {
  credential: [
    {
      own: 'own_application:view',
      staff: 'credential_file:view',
      find: (db, id) =>
        db
          .select({ ownerId: application.applicantUserId })
          .from(applicationEvidence)
          .innerJoin(application, eq(application.id, applicationEvidence.applicationId))
          .where(eq(applicationEvidence.fileId, id)),
    },
    ...[verifiedCredential, verifiedGlobalId].map((table): Link => ({
      own: 'own_profile:view',
      staff: 'credential_file:view',
      find: (db, id) =>
        db
          .select({ ownerId: memberOwner })
          .from(table)
          .innerJoin(member, eq(member.id, table.memberId))
          .where(eq(table.evidenceFileId, id)),
    })),
    {
      // The person who asked. Evidence about a member that staff added opens for staff only.
      own: 'own_profile:view',
      staff: 'credential_file:view',
      find: (db, id) =>
        db
          .select({ ownerId: approvalRequest.requestedBy })
          .from(memberRequest)
          .innerJoin(approvalRequest, eq(approvalRequest.id, memberRequest.approvalRequestId))
          .where(eq(memberRequest.evidenceFileId, id)),
    },
    {
      // Whoever decides on a suspension or a closure sees the evidence for that request, and no other.
      staff: 'chapter_status:approve',
      find: (db, id) =>
        db
          .select({ ownerId: approvalRequest.requestedBy })
          .from(memberRequest)
          .innerJoin(approvalRequest, eq(approvalRequest.id, memberRequest.approvalRequestId))
          .where(
            and(eq(memberRequest.evidenceFileId, id), eq(memberRequest.kind, 'chapter_status')),
          ),
    },
  ],
  headshot: [
    {
      own: 'own_profile:view',
      staff: 'headshot_file:view',
      find: (db, id) =>
        db
          .select({ ownerId: memberOwner })
          .from(memberProfile)
          .innerJoin(member, eq(member.id, memberProfile.memberId))
          .where(eq(memberProfile.photoFileId, id)),
    },
  ],
  minutes: [
    // The Secretary opens every version. Drafts are theirs alone.
    { staff: 'minutes:prepare', find: inMinutes(sql`true`) },
    { staff: 'minutes_file:view', find: inMinutes(isNotNull(minutesVersion.approvalRequestId)!) },
    {
      // Whoever stands in for the President: only while a decision is waited for (decision 34).
      staff: 'minutes:stand_in',
      find: inMinutes(sql`exists (select 1 from approval_request r where r.id = ${minutesVersion.approvalRequestId}
        and r.withdrawn_at is null and not exists (select 1 from approval_decision d where d.request_id = r.id))`),
    },
    {
      // The Board: the version that is open to it now, without the private attachments.
      staff: 'minutes_shared:view',
      find: inMinutes(
        sql`${minutesVersion.id} = minutes_shared_version(${minutesVersion.minutesId})`,
        eq(minutesAttachment.isPrivate, false),
      ),
    },
  ],
  finance_evidence: [
    {
      staff: 'bank_file:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: bankStatement.id })
            .from(bankStatement)
            .where(eq(bankStatement.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
    {
      staff: 'match_evidence:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: paymentMatch.id })
            .from(paymentMatch)
            .where(eq(paymentMatch.evidenceFileId, id))
        ).map(() => ({ ownerId: null })),
    },
    {
      staff: 'match_evidence:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: adjustment.id })
            .from(adjustment)
            .where(or(eq(adjustment.evidenceFileId, id), eq(adjustment.executedFileId, id)))
        ).map(() => ({ ownerId: null })),
    },
    {
      staff: 'match_evidence:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: exceptionClosure.id })
            .from(exceptionClosure)
            .where(eq(exceptionClosure.evidenceFileId, id))
        ).map(() => ({ ownerId: null })),
    },
    {
      staff: 'match_evidence:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: differenceExplanation.id })
            .from(differenceExplanation)
            .where(eq(differenceExplanation.evidenceFileId, id))
        ).map(() => ({ ownerId: null })),
    },
    {
      staff: 'transfer:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: transferEvidence.id })
            .from(transferEvidence)
            .where(eq(transferEvidence.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
    {
      // An approver sees the evidence of a proposal, and no other.
      staff: 'match_evidence:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: transferEvidence.id })
            .from(transferEvidence)
            .innerJoin(
              paymentMatchEvidence,
              eq(paymentMatchEvidence.evidenceId, transferEvidence.id),
            )
            .where(eq(transferEvidence.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  receipt: [
    {
      own: 'own_receipt:view',
      staff: 'receipt_file:view',
      find: (db, id) =>
        db
          .select({ ownerId: memberOwner })
          .from(receipt)
          .innerJoin(allocation, eq(allocation.id, receipt.allocationId))
          .innerJoin(invoice, eq(invoice.id, allocation.invoiceId))
          .innerJoin(member, eq(member.id, invoice.memberId))
          .where(eq(receipt.fileId, id)),
    },
  ],
  certificate: [
    {
      // The owner opens a valid one. A corrected or withdrawn one is only named in their list.
      own: 'own_certificate:view',
      staff: 'certificate_file:view',
      find: (db, id) =>
        db
          .select({ ownerId: memberOwner })
          .from(certificate)
          .innerJoin(registration, eq(registration.id, certificate.registrationId))
          .innerJoin(member, eq(member.id, registration.memberId))
          .where(and(eq(certificate.fileId, id), isNull(certificate.revokedAt))),
    },
    {
      staff: 'certificate_file:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: certificate.id })
            .from(certificate)
            .where(eq(certificate.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  certificate_signature: [
    {
      staff: 'certificate:prepare',
      find: async (db, id) =>
        (
          await db
            .select({ id: certificateTemplate.id })
            .from(certificateTemplate)
            .where(eq(certificateTemplate.signatureFileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  // Education, and whoever decides about the list.
  credit_evidence: (['certificate:prepare', 'eligibility:approve'] as const).map((staff) => ({
    staff,
    find: async (db, id) =>
      (
        await db
          .select({ id: certificateBatch.id })
          .from(certificateBatch)
          .where(eq(certificateBatch.creditEvidenceId, id))
      ).map(() => ({ ownerId: null })),
  })),
  import_source: [
    {
      staff: 'import:approve',
      find: async (db, id) =>
        (
          await db
            .select({ id: importBatch.id })
            .from(importBatch)
            .where(eq(importBatch.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  history_source: [
    {
      staff: 'history:approve',
      find: async (db, id) =>
        (
          await db
            .select({ id: importBatch.id })
            .from(importBatch)
            .where(eq(importBatch.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  bank_statement: [
    {
      staff: 'bank_file:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: bankStatement.id })
            .from(bankStatement)
            .where(eq(bankStatement.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  // Everyone who may see the event gets a smaller copy from the event itself, not this file.
  event_image: [
    {
      staff: 'event:view',
      find: async (db, id) => {
        const used = await db
          .select({ id: event.id })
          .from(event)
          .leftJoin(eventChange, eq(eventChange.eventId, event.id))
          .where(or(eq(event.imageFileId, id), eq(eventChange.imageFileId, id)));
        return used.map(() => ({ ownerId: null }));
      },
    },
  ],
  // Visitors get a smaller copy from the website itself, and only while a published page uses it.
  website_picture: [
    {
      staff: 'website:edit',
      find: async (db, id) =>
        (
          await db
            .select({ id: websitePicture.id })
            .from(websitePicture)
            .where(eq(websitePicture.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  attendance_report: [
    {
      staff: 'attendance:manage',
      find: async (db, id) =>
        (
          await db
            .select({ id: attendanceImport.id })
            .from(attendanceImport)
            .where(eq(attendanceImport.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  payout_report: [
    {
      staff: 'settlement:view',
      find: async (db, id) =>
        (
          await db.select({ id: settlement.id }).from(settlement).where(eq(settlement.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  handover_evidence: [
    {
      staff: 'handover:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: roleHandover.id })
            .from(roleHandover)
            .where(eq(roleHandover.evidenceFileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
  member_resource: [
    {
      shared: {
        permission: 'member_resource:view',
        when: async (db, id) =>
          (await db.$count(
            memberResource,
            and(
              eq(memberResource.fileId, id),
              isNotNull(memberResource.publishedAt),
              isNull(memberResource.removedAt),
            ),
          )) > 0,
      },
      staff: 'resource:view',
      find: async (db, id) =>
        (
          await db
            .select({ id: memberResource.id })
            .from(memberResource)
            .where(eq(memberResource.fileId, id))
        ).map(() => ({ ownerId: null })),
    },
  ],
};

type FileRow = typeof storedFile.$inferSelect;
export type FileDecision =
  | { decision: 'allowed'; file: FileRow; as: 'owner' | 'staff' }
  | { decision: Exclude<Decision, 'allowed'> };

/** Decides from the records that use the file, every time. A file that is not ready opens for nobody. */
export async function decideFile(
  db: Executor,
  actor: Actor | null,
  fileId: string,
): Promise<FileDecision> {
  if (!actor) return { decision: 'unauthenticated' };
  if (!z.uuid().safeParse(fileId).success) return { decision: 'denied' };
  const [file] = await db.select().from(storedFile).where(eq(storedFile.id, fileId));
  if (!file?.kind || file.scanStatus !== 'clean' || file.removedAt) return { decision: 'denied' };
  // While minutes are closed, their papers open for nobody, not even for the person who added them.
  if (file.kind === 'minutes' && getEnv().MINUTES_MODE !== 'open') return { decision: 'denied' };
  if (file.kind === 'handover_evidence' && getEnv().HANDOVER_MODE === 'closed')
    return { decision: 'denied' };
  if (file.kind === 'member_resource' && getEnv().RESOURCES_MODE !== 'open')
    return { decision: 'denied' };

  const answers: Decision[] = [];
  let linked = false;
  for (const link of links[file.kind]) {
    const owners = await link.find(db, file.id);
    if (!owners.length) continue;
    linked = true;
    for (const { ownerId } of link.own ? owners : [])
      if ((await decideOwnInStanding(db, actor, link.own!, ownerId)) === 'allowed')
        return { decision: 'allowed', file, as: 'owner' };
    if (link.shared && (await link.shared.when(db, file.id)))
      answers.push(
        await decideOwnInStanding(db, actor, link.shared.permission, actor?.userId ?? null),
      );
    answers.push(decide(actor, link.staff));
  }
  // Not used by any record yet: only the person who added it, and only while they may add such files.
  const { upload } = kindRules[file.kind];
  if (!linked && upload) {
    const answer = decideOwn(actor, upload, file.uploadedBy);
    if (answer === 'allowed') return { decision: 'allowed', file, as: 'owner' };
    answers.push(answer);
  }
  if (answers.includes('allowed')) return { decision: 'allowed', file, as: 'staff' };
  return { decision: answers.includes('mfa_required') ? 'mfa_required' : 'denied' };
}

export const linkSeconds = 120;

const signature = (fileId: string, sessionId: string, until: number) =>
  createHmac('sha256', getEnv().AUTH_SECRET)
    .update(`file-link:${fileId}:${sessionId}:${until}`)
    .digest('base64url');

/** Works for two minutes, in this person's session only. It adds to the permission check, never replaces it. */
export function createFileLink(actor: Actor, fileId: string, now = Date.now()): string {
  const until = Math.floor(now / 1000) + linkSeconds;
  const key = signature(fileId, actor.sessionId, until);
  return `/api/files/${fileId}?${new URLSearchParams({ until: String(until), key })}`;
}

export function isFileLinkValid(
  actor: Actor,
  fileId: string,
  query: URLSearchParams,
  now = Date.now(),
): boolean {
  const until = Number(query.get('until'));
  const given = Buffer.from(query.get('key') ?? '');
  if (!Number.isInteger(until) || until * 1000 <= now || until * 1000 > now + linkSeconds * 1000)
    return false;
  const expected = Buffer.from(signature(fileId, actor.sessionId, until));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Reads an allowed file and records it. Null when the stored copy is missing or was altered. */
export async function readFileFor(
  db: Database,
  actor: Actor,
  allowed: Extract<FileDecision, { decision: 'allowed' }>,
  storage: PrivateStorage = createStorage(getEnv()),
) {
  const { file } = allowed;
  const body = await storage.get(file.storageKey);
  if (!body || sha256(body) !== file.releasedSha256) return null;
  await recordAudit(db, {
    actorId: actor.userId,
    action: 'file.opened',
    targetType: 'file',
    targetId: file.id,
    metadata: { kind: file.kind, as: allowed.as },
  });
  return { body, type: file.releasedType!, name: file.originalName };
}
