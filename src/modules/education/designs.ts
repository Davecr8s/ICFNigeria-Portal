import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import type { Database, Executor } from '@/platform/database/client';
import { approvalRequest, certificateTemplate, storedFile, user } from '@/platform/database/schema';
import type { FileKind } from '@/platform/files/kinds';
import type { Actor } from '@/platform/permissions/policy';
import { isPrintable } from './certificate-document';
import { EventError } from './errors';
import {
  openRequest,
  readDecision,
  recordDecision,
  requestState,
  tellApprovers,
  withdrawRequest,
} from './qualify-approval';
import { authorise, mentionsCredit, optional, parse, reason, requireCertificates } from './shared';

const auditDesign = (
  db: Executor,
  actor: Actor,
  id: string,
  action: string,
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) =>
  recordAudit(db, {
    actorId: actor.userId,
    action: `certificate_template.${action}`,
    targetType: 'certificate_template',
    targetId: id,
    ...more,
  });

const line = (min: number, max: number) => z.string().trim().min(min).max(max);
const proposal = z
  .object({
    name: line(3, 100),
    title: line(3, 60),
    lead: line(3, 160),
    statement: line(3, 200),
    signatoryName: optional(line(3, 80)),
    signatoryRole: optional(line(3, 80)),
    signature: optional(z.uuid()),
    minutes: z.enum(['show', 'hide']),
    reason,
  })
  .refine((data) => (data.signatoryName === null) === (data.signatoryRole === null))
  .refine((data) => data.signature === null || data.signatoryName !== null);

/** A checked file that this person added. */
export async function requireOwnFile(db: Executor, actor: Actor, id: string, kind: FileKind) {
  const [file] = await db
    .select({ status: storedFile.scanStatus })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.id, id),
        eq(storedFile.kind, kind),
        eq(storedFile.uploadedBy, actor.userId),
        isNull(storedFile.removedAt),
      ),
    );
  if (!file) throw new EventError('invalid_input');
  if (file.status !== 'clean') throw new EventError('file_not_ready');
}
export const listOwnFiles = (db: Executor, actor: Actor, kind: FileKind) =>
  db
    .select({
      id: storedFile.id,
      name: storedFile.originalName,
      status: storedFile.scanStatus,
      at: storedFile.createdAt,
    })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.kind, kind),
        eq(storedFile.uploadedBy, actor.userId),
        isNull(storedFile.removedAt),
      ),
    )
    .orderBy(desc(storedFile.createdAt))
    .limit(20);

/** Asks for a design, or for the next version of one with the same name. It never changes afterwards. */
export async function proposeDesign(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'certificate:prepare');
  requireCertificates();
  const { name, reason: why, minutes, signature, ...text } = parse(proposal, input);
  if (mentionsCredit(...Object.values(text))) throw new EventError('credit_words');
  if (!(await isPrintable(...Object.values(text).map((one) => one ?? ''))))
    throw new EventError('letters');
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(72419023)`);
    if (signature) await requireOwnFile(tx, actor, signature, 'certificate_signature');
    const [last] = await tx
      .select({
        name: certificateTemplate.name,
        version: certificateTemplate.version,
        state: requestState(certificateTemplate.approvalRequestId),
      })
      .from(certificateTemplate)
      .where(sql`lower(${certificateTemplate.name}) = lower(${name})`)
      .orderBy(desc(certificateTemplate.version))
      .limit(1);
    if (last?.state === 'waiting') throw new EventError('change_open');
    const request = await openRequest(tx, actor, 'certificate_template', why);
    const [row] = await tx
      .insert(certificateTemplate)
      .values({
        ...text,
        name: last?.name ?? name,
        version: (last?.version ?? 0) + 1,
        signatureFileId: signature,
        showMinutes: minutes === 'show',
        approvalRequestId: request,
        createdBy: actor.userId,
      })
      .returning({ id: certificateTemplate.id });
    await tellApprovers(tx, actor, ['certificate_template', row!.id], request);
    await auditDesign(tx, actor, row!.id, 'proposed', { reason: why });
    return row!.id;
  });
}

export async function withdrawDesign(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'certificate:prepare');
  const data = parse(z.object({ design: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(certificateTemplate)
      .where(eq(certificateTemplate.id, data.design));
    if (!row) throw new EventError('not_found');
    await withdrawRequest(tx, row.approvalRequestId);
    await auditDesign(tx, actor, row.id, 'withdrawn');
  });
}

export async function decideDesign(db: Database, actor: Actor, input: unknown) {
  const data = readDecision(actor, input);
  requireCertificates();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(certificateTemplate)
      .where(eq(certificateTemplate.approvalRequestId, data.request));
    if (!row) throw new EventError('not_found');
    const { words, metadata } = await recordDecision(
      tx,
      actor,
      data,
      ['certificate_template', row.id],
      new Set([row.createdBy]),
    );
    await auditDesign(tx, actor, row.id, data.decision, { reason: words, metadata });
    return data.decision;
  });
}

const designRows = (db: Executor) =>
  db
    .select({
      id: certificateTemplate.id,
      name: certificateTemplate.name,
      version: certificateTemplate.version,
      title: certificateTemplate.title,
      lead: certificateTemplate.lead,
      statement: certificateTemplate.statement,
      signatoryName: certificateTemplate.signatoryName,
      signatoryRole: certificateTemplate.signatoryRole,
      hasSignature: sql<boolean>`${certificateTemplate.signatureFileId} is not null`,
      showMinutes: certificateTemplate.showMinutes,
      createdBy: certificateTemplate.createdBy,
      by: user.name,
      at: certificateTemplate.createdAt,
      request: certificateTemplate.approvalRequestId,
      reason: approvalRequest.reason,
      state: requestState(certificateTemplate.approvalRequestId),
    })
    .from(certificateTemplate)
    .innerJoin(user, eq(user.id, certificateTemplate.createdBy))
    .innerJoin(approvalRequest, eq(approvalRequest.id, certificateTemplate.approvalRequestId))
    .orderBy(asc(certificateTemplate.name), desc(certificateTemplate.version));
export type DesignRow = Awaited<ReturnType<typeof designRows>>[number];

export async function listAllDesigns(db: Database, actor: Actor) {
  authorise(actor, 'certificate:prepare');
  return designRows(db);
}
export async function listWaitingDesigns(db: Database, actor: Actor) {
  authorise(actor, 'eligibility:approve');
  return (await designRows(db)).filter((row) => row.state === 'waiting');
}
/** The newest approved version of each design. */
export async function listDesigns(db: Executor, actor: Actor) {
  authorise(actor, 'certificate:prepare');
  const names = new Set<string>();
  return (await designRows(db)).filter((row) => {
    if (row.state !== 'approved' || names.has(row.name)) return false;
    names.add(row.name);
    return true;
  });
}
