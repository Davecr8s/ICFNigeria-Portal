import { randomInt } from 'node:crypto';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { readGuestToken } from '@/platform/auth/links';
import { withinLimit } from '@/platform/auth/limits';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalRequest,
  certificate,
  certificateBatch,
  certificateBatchItem,
  certificateChange,
  certificateTemplate,
  eligibilityDecision,
  event,
  member,
  registration,
  storedFile,
  user,
} from '@/platform/database/schema';
import { safeName } from '@/platform/files/names';
import { sha256 } from '@/platform/files/upload';
import { enqueue } from '@/platform/jobs/client';
import { JobError } from '@/platform/jobs/run';
import type { MessageKindName } from '@/platform/messages/kinds';
import { queueMessage } from '@/platform/messages/queue';
import { decide, type Actor } from '@/platform/permissions/policy';
import { memberOwner } from '@/platform/permissions/standing';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import {
  drawCertificate,
  isPrintable,
  UnprintableError,
  type CertificateContent,
} from './certificate-document';
import { listDesigns } from './designs';
import { EventError } from './errors';
import { placesOf } from './matching';
import {
  openRequest,
  readDecision,
  recordDecision,
  requestState,
  tellApprovers,
  withdrawRequest,
} from './qualify-approval';
import { authorise, creditOpen, lockEvent, parse, reason, requireCertificates } from './shared';

/** Letters and digits that nobody confuses. Fifty bits, so that a number cannot be guessed. */
const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const some = (count: number) =>
  Array.from({ length: count }, () => letters[randomInt(letters.length)]).join('');
export const newNumber = (at = new Date()) => `${at.getUTCFullYear()}-${some(5)}-${some(5)}`;

const auditCertificate = (
  db: Executor,
  actorId: string | null,
  id: string,
  action: string,
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) =>
  recordAudit(db, {
    actorId,
    action: `certificate.${action}`,
    targetType: 'certificate',
    targetId: id,
    ...more,
  });

/** Credit that was switched off is not printed on a new certificate, whatever an older list says. */
function requireCredit(creditType: string | null) {
  if (creditType && !creditOpen()) throw new EventError('credit_closed');
}

/** Writes the certificates of a list that was just approved, in the same transaction. The PDFs follow in jobs. */
export async function issueList(tx: Transaction, actor: Actor, batchId: string): Promise<number> {
  const people = await tx
    .select({
      registrationId: registration.id,
      batchItemId: certificateBatchItem.id,
      recipientName: registration.fullName,
      templateId: certificateTemplate.id,
      eventTitle: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      minutes: eligibilityDecision.minutesAttended,
      showMinutes: certificateTemplate.showMinutes,
      creditType: certificateBatch.creditType,
      creditWording: certificateBatch.creditWording,
    })
    .from(certificateBatchItem)
    .innerJoin(certificateBatch, eq(certificateBatch.id, certificateBatchItem.batchId))
    .innerJoin(certificateTemplate, eq(certificateTemplate.id, certificateBatch.templateId))
    .innerJoin(event, eq(event.id, certificateBatch.eventId))
    .innerJoin(registration, eq(registration.id, certificateBatchItem.registrationId))
    .innerJoin(eligibilityDecision, eq(eligibilityDecision.id, certificateBatchItem.decisionId))
    .where(eq(certificateBatchItem.batchId, batchId));
  if (!people.length) return 0;
  requireCertificates();
  requireCredit(people[0]!.creditType);
  const now = new Date();
  const issued = await tx
    .insert(certificate)
    .values(
      people.map(({ minutes, showMinutes, ...one }) => ({
        ...one,
        minutesAttended: showMinutes ? minutes : null,
        number: newNumber(now),
        issuedAt: now,
      })),
    )
    .returning({ id: certificate.id });
  for (const { id } of issued) {
    await enqueue(tx, 'document.create', { documentId: id }, id);
    await auditCertificate(tx, actor.userId, id, 'issued', { metadata: { list: batchId } });
  }
  return issued.length;
}

/** Who a certificate belongs to: an account, a guest who gets a private link, or nobody who can be reached. */
async function ownerOf(db: Executor, registrationId: string) {
  const [row] = await db
    .select({ userId: memberOwner, guestId: registration.guestId })
    .from(registration)
    .leftJoin(member, eq(member.id, registration.memberId))
    .where(eq(registration.id, registrationId));
  return row!;
}
async function tellOwner(
  tx: Transaction,
  registrationId: string,
  kind: MessageKindName,
  id: string,
) {
  const { userId, guestId } = await ownerOf(tx, registrationId);
  const to = userId ?? (guestId ? { guest: guestId } : null);
  if (to) await queueMessage(tx, { kind, to, about: ['certificate', id], key: id });
}

const tries = 3;
/** Makes the PDF of one certificate. A repeat, a second worker or a crash in between still leaves one of each. */
export function createCertificateMaker(db: Database, storage: PrivateStorage) {
  return async ({ documentId }: { documentId: string }): Promise<string> => {
    const result = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(certificate)
        .where(eq(certificate.id, documentId))
        .for('update');
      if (row?.status !== 'waiting' || !row.templateId || row.revokedAt) return 'nothing_to_do';
      const attempts = row.attempts + 1;
      let body: Buffer;
      // The same key and the same bytes each time, so an attempt that stopped here leaves nothing extra behind.
      const storageKey = `files/certificate/${row.id}`;
      try {
        body = await drawCertificate(await contentOf(tx, storage, row, row.templateId));
        await storage.put(storageKey, body);
      } catch (error) {
        const code = error instanceof UnprintableError ? 'letters' : 'not_made';
        const isOver = code === 'letters' || attempts >= tries;
        await tx
          .update(certificate)
          .set({ status: isOver ? 'failed' : 'waiting', attempts, lastError: code })
          .where(eq(certificate.id, row.id));
        return isOver ? 'failed' : new JobError(code);
      }
      const now = new Date();
      const type = 'application/pdf';
      const [file] = await tx
        .insert(storedFile)
        .values({
          kind: 'certificate',
          storageKey,
          originalName: safeName(`Certificate ${row.number}.pdf`, type),
          contentType: type,
          byteSize: body.byteLength,
          sha256: sha256(body),
          // The portal made it, so there is nothing to scan.
          scanStatus: 'clean',
          checkedAt: now,
          releasedType: type,
          releasedSize: body.byteLength,
          releasedSha256: sha256(body),
        })
        .returning({ id: storedFile.id });
      await tx
        .update(certificate)
        .set({ status: 'ready', fileId: file!.id, attempts, lastError: null })
        .where(eq(certificate.id, row.id));
      await auditCertificate(tx, null, row.id, 'made', { metadata: { file: file!.id } });
      await tellOwner(
        tx,
        row.registrationId,
        row.replacesCertificateId ? 'certificate.corrected' : 'certificate.ready',
        row.id,
      );
      return 'made';
    });
    if (result instanceof JobError) throw result;
    return result;
  };
}

type Design = typeof certificateTemplate.$inferSelect;
async function designOf(db: Executor, storage: PrivateStorage, id: string) {
  const [design] = await db
    .select()
    .from(certificateTemplate)
    .where(eq(certificateTemplate.id, id));
  return { design: design!, signature: await signatureOf(db, storage, design!) };
}
async function signatureOf(db: Executor, storage: PrivateStorage, design: Design) {
  if (!design.signatureFileId) return null;
  const [file] = await db
    .select()
    .from(storedFile)
    .where(and(eq(storedFile.id, design.signatureFileId), isNull(storedFile.removedAt)));
  const body = file && (await storage.get(file.storageKey));
  if (!body || sha256(body) !== file.releasedSha256) throw new Error('The signature is missing');
  return body;
}
async function contentOf(
  db: Executor,
  storage: PrivateStorage,
  row: typeof certificate.$inferSelect,
  templateId: string,
): Promise<CertificateContent> {
  const { design, signature } = await designOf(db, storage, templateId);
  return {
    ...row,
    eventTitle: row.eventTitle!,
    startsAt: row.startsAt!,
    title: design.title,
    lead: design.lead,
    statement: design.statement,
    signatoryName: design.signatoryName,
    signatoryRole: design.signatoryRole,
    signature,
  };
}

/** What a design or a waiting list would give, marked as a sample and with an invented person. */
export async function drawSample(
  db: Database,
  actor: Actor,
  input: unknown,
  storage = createStorage(getEnv()),
): Promise<Buffer | null> {
  if (decide(actor, 'certificate:prepare') !== 'allowed') authorise(actor, 'eligibility:approve');
  const query = z.object({ design: z.uuid().optional(), list: z.uuid().optional() });
  const data = query.safeParse(input);
  if (!data.success) return null;
  const { list, design: chosen } = data.data;
  const [batch] = list
    ? await db
        .select({
          templateId: certificateBatch.templateId,
          creditType: certificateBatch.creditType,
          creditWording: certificateBatch.creditWording,
          eventTitle: event.title,
          startsAt: event.startsAt,
        })
        .from(certificateBatch)
        .innerJoin(event, eq(event.id, certificateBatch.eventId))
        .where(eq(certificateBatch.id, list))
    : [];
  const id = list ? batch?.templateId : chosen;
  if (!id || !(await db.$count(certificateTemplate, eq(certificateTemplate.id, id)))) return null;
  const { design, signature } = await designOf(db, storage, id);
  return drawCertificate({
    ...design,
    signature,
    number: 'SAMPLE',
    issuedAt: new Date(),
    recipientName: 'Ọlá Example',
    eventTitle: batch?.eventTitle ?? 'Title of the event',
    startsAt: batch?.startsAt ?? new Date(),
    minutesAttended: design.showMinutes ? 60 : null,
    creditType: batch?.creditType ?? null,
    creditWording: batch?.creditWording ?? null,
    isSample: true,
  });
}

const findRows = (db: Executor) =>
  db
    .select({
      id: certificate.id,
      number: certificate.number,
      name: certificate.recipientName,
      eventId: registration.eventId,
      eventTitle: event.title,
      startsAt: event.startsAt,
      issuedAt: certificate.issuedAt,
      status: certificate.status,
      error: certificate.lastError,
      fileId: certificate.fileId,
      revokedAt: certificate.revokedAt,
      revokeReason: certificate.revokeReason,
      replacedBy: sql<
        string | null
      >`(select n.number from certificate n where n.replaces_certificate_id = "certificate"."id")`,
      replaces: sql<
        string | null
      >`(select o.number from certificate o where o.id = "certificate"."replaces_certificate_id")`,
    })
    .from(certificate)
    // Rows from before P29 have no design and no PDF.
    .innerJoin(certificateTemplate, eq(certificateTemplate.id, certificate.templateId))
    .innerJoin(registration, eq(registration.id, certificate.registrationId))
    .innerJoin(event, eq(event.id, registration.eventId))
    .leftJoin(member, eq(member.id, registration.memberId))
    .$dynamic();
export type CertificateRow = Awaited<ReturnType<typeof findRows>>[number];

/** Something must have gone wrong with a job that still waits after an hour. */
export const canRetry = (row: Pick<CertificateRow, 'status' | 'issuedAt' | 'revokedAt'>) =>
  row.revokedAt === null &&
  (row.status === 'failed' ||
    (row.status === 'waiting' && row.issuedAt.getTime() < Date.now() - 3_600_000));

export const certificatePageSize = 100;
const ofEvent = (eventId?: string) =>
  z.uuid().safeParse(eventId).success ? eq(registration.eventId, eventId!) : undefined;

/** One page of certificates: those that could not be made, then the newest. */
export async function listCertificates(db: Database, actor: Actor, eventId?: string, page = 1) {
  authorise(actor, 'certificate:prepare');
  return findRows(db)
    .where(ofEvent(eventId))
    .orderBy(
      sql`${certificate.status} <> 'failed' or ${certificate.revokedAt} is not null`,
      desc(certificate.issuedAt),
      asc(certificate.recipientName),
      certificate.id,
    )
    .limit(certificatePageSize)
    .offset((page - 1) * certificatePageSize);
}
export async function countCertificates(
  db: Database,
  actor: Actor,
  eventId?: string,
): Promise<{ total: number; failed: number }> {
  authorise(actor, 'certificate:prepare');
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      failed: sql<number>`count(*) filter (where ${certificate.status} = 'failed' and ${certificate.revokedAt} is null)::int`,
    })
    .from(certificate)
    .innerJoin(registration, eq(registration.id, certificate.registrationId))
    .where(ofEvent(eventId));
  return row!;
}
export async function countFailedCertificates(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'certificate:prepare');
  return db.$count(
    certificate,
    and(eq(certificate.status, 'failed'), isNull(certificate.revokedAt)),
  );
}

const changeRows = (db: Executor) =>
  db
    .select({
      id: certificateChange.id,
      certificateId: certificateChange.certificateId,
      number: certificate.number,
      eventTitle: certificate.eventTitle,
      oldName: certificate.recipientName,
      kind: certificateChange.kind,
      name: certificateChange.recipientName,
      designId: certificateChange.templateId,
      design: sql<
        string | null
      >`(select t.name || ', version ' || t.version from certificate_template t where t.id = "certificate_change"."template_id")`,
      oldDesign: sql<string>`(select t.name || ', version ' || t.version from certificate_template t where t.id = "certificate"."template_id")`,
      registrationId: certificate.registrationId,
      eventId: registration.eventId,
      createdBy: certificateChange.createdBy,
      by: user.name,
      at: certificateChange.createdAt,
      request: certificateChange.approvalRequestId,
      reason: approvalRequest.reason,
      state: requestState(certificateChange.approvalRequestId),
      answer: sql<
        string | null
      >`(select d.reason from approval_decision d where d.request_id = "certificate_change"."approval_request_id")`,
    })
    .from(certificateChange)
    .innerJoin(certificate, eq(certificate.id, certificateChange.certificateId))
    .innerJoin(registration, eq(registration.id, certificate.registrationId))
    .innerJoin(user, eq(user.id, certificateChange.createdBy))
    .innerJoin(approvalRequest, eq(approvalRequest.id, certificateChange.approvalRequestId))
    .orderBy(asc(certificateChange.createdAt))
    .$dynamic();
export type ChangeRow = Awaited<ReturnType<typeof changeRows>>[number];

/** One certificate with everything that came before and after it, and every request about them. */
export async function getCertificate(db: Database, actor: Actor, id: unknown) {
  authorise(actor, 'certificate:prepare');
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select({
      registrationId: certificate.registrationId,
      templateId: certificate.templateId,
      minutes: certificate.minutesAttended,
      creditType: certificate.creditType,
      creditWording: certificate.creditWording,
    })
    .from(certificate)
    .where(eq(certificate.id, id as string));
  if (!row) return null;
  const versions = await findRows(db)
    .where(eq(certificate.registrationId, row.registrationId))
    .orderBy(asc(certificate.issuedAt));
  const shown = versions.find((one) => one.id === id);
  if (!shown) return null;
  const changes = await changeRows(db).where(eq(certificate.registrationId, row.registrationId));
  return {
    ...shown,
    ...row,
    isOwn: (await personOn(db, { ...shown, ...row })) === actor.userId,
    versions,
    changes,
    open: changes.find((one) => one.certificateId === id && one.state === 'waiting') ?? null,
  };
}

async function lockCertificate(tx: Transaction, id: string) {
  const [found] = await tx
    .select({ eventId: registration.eventId })
    .from(certificate)
    .innerJoin(registration, eq(registration.id, certificate.registrationId))
    .where(eq(certificate.id, id));
  if (!found) throw new EventError('not_found');
  await lockEvent(tx, found.eventId);
  const [row] = await tx.select().from(certificate).where(eq(certificate.id, id)).for('update');
  return { ...row!, eventId: found.eventId };
}

const change = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('correct'),
    certificate: z.uuid(),
    name: z.string().trim().min(2).max(200),
    design: z.uuid(),
    reason,
  }),
  z.object({ kind: z.literal('withdraw'), certificate: z.uuid(), reason }),
]);

/** Asks for a correction or a withdrawal. Nothing about the certificate changes before someone else approves. */
export async function askChange(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'certificate:prepare');
  requireCertificates();
  const data = parse(change, input);
  if (data.kind === 'correct' && !(await isPrintable(data.name))) throw new EventError('letters');
  return db.transaction(async (tx) => {
    const row = await lockCertificate(tx, data.certificate);
    if (row.revokedAt || !row.templateId) throw new EventError('not_open');
    if ((await personOn(tx, row)) === actor.userId) throw new EventError('own_certificate');
    const waiting = await changeRows(tx).where(eq(certificateChange.certificateId, row.id));
    if (waiting.some((one) => one.state === 'waiting')) throw new EventError('change_open');
    if (data.kind === 'correct') {
      if (data.name === row.recipientName && data.design === row.templateId)
        throw new EventError('nothing_new');
      const designs = await listDesigns(tx, actor);
      if (data.design !== row.templateId && !designs.some((one) => one.id === data.design))
        throw new EventError('invalid_input');
    }
    const request = await openRequest(tx, actor, 'certificate_change', data.reason);
    const [added] = await tx
      .insert(certificateChange)
      .values({
        certificateId: row.id,
        kind: data.kind,
        recipientName: data.kind === 'correct' ? data.name : null,
        templateId: data.kind === 'correct' ? data.design : null,
        approvalRequestId: request,
        createdBy: actor.userId,
      })
      .returning({ id: certificateChange.id });
    await tellApprovers(tx, actor, ['certificate', row.id], request);
    await auditCertificate(tx, actor.userId, row.id, 'change_asked', {
      reason: data.reason,
      metadata: { change: added!.id, kind: data.kind },
    });
    return added!.id;
  });
}

export async function withdrawCertificateChange(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'certificate:prepare');
  const data = parse(z.object({ change: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(certificateChange)
      .where(eq(certificateChange.id, data.change));
    if (!row) throw new EventError('not_found');
    await lockCertificate(tx, row.certificateId);
    await withdrawRequest(tx, row.approvalRequestId);
    await auditCertificate(tx, actor.userId, row.certificateId, 'change_withdrawn', {
      metadata: { change: row.id },
    });
  });
}

/** The account of the person on a certificate, also when they registered as a guest with its address. */
const personOn = async (db: Executor, one: { eventId: string; registrationId: string }) =>
  (await placesOf(db, one.eventId)).find((place) => place.id === one.registrationId)?.userId ??
  null;
/** Everyone who asked for this change or is on the certificate. */
const partOf = async (
  db: Executor,
  one: { createdBy: string; eventId: string; registrationId: string },
) => new Set([one.createdBy, (await personOn(db, one)) ?? '']);

/** An approved change ends the old certificate. A correction makes the new one in the same step. */
export async function decideCertificateChange(db: Database, actor: Actor, input: unknown) {
  const data = readDecision(actor, input);
  requireCertificates();
  return db.transaction(async (tx) => {
    const [asked] = await changeRows(tx).where(
      eq(certificateChange.approvalRequestId, data.request),
    );
    if (!asked) throw new EventError('not_found');
    const old = await lockCertificate(tx, asked.certificateId);
    const { words, metadata } = await recordDecision(
      tx,
      actor,
      data,
      ['certificate', old.id],
      await partOf(tx, asked),
    );
    await auditCertificate(tx, actor.userId, old.id, `change_${data.decision}`, {
      reason: words,
      metadata: { change: asked.id, kind: asked.kind, ...metadata },
    });
    if (data.decision === 'returned') return data.decision;
    const now = new Date();
    await tx
      .update(certificate)
      .set({ revokedAt: now, revokedBy: actor.userId, revokeReason: asked.reason })
      .where(eq(certificate.id, old.id));
    if (asked.kind === 'withdraw') {
      await tellOwner(tx, old.registrationId, 'certificate.withdrawn', old.id);
      return data.decision;
    }
    requireCredit(old.creditType);
    const [facts] = await tx
      .select({
        showMinutes: certificateTemplate.showMinutes,
        minutes: eligibilityDecision.minutesAttended,
        eventTitle: event.title,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
      })
      .from(certificateBatchItem)
      .innerJoin(certificateBatch, eq(certificateBatch.id, certificateBatchItem.batchId))
      .innerJoin(event, eq(event.id, certificateBatch.eventId))
      .innerJoin(eligibilityDecision, eq(eligibilityDecision.id, certificateBatchItem.decisionId))
      .innerJoin(certificateTemplate, eq(certificateTemplate.id, asked.designId!))
      .where(eq(certificateBatchItem.id, old.batchItemId));
    const [added] = await tx
      .insert(certificate)
      .values({
        number: newNumber(now),
        registrationId: old.registrationId,
        batchItemId: old.batchItemId,
        recipientName: asked.name!,
        issuedAt: now,
        templateId: asked.designId,
        eventTitle: facts!.eventTitle,
        startsAt: facts!.startsAt,
        endsAt: facts!.endsAt,
        minutesAttended: facts!.showMinutes ? facts!.minutes : null,
        creditType: old.creditType,
        creditWording: old.creditWording,
        replacesCertificateId: old.id,
      })
      .returning({ id: certificate.id });
    await enqueue(tx, 'document.create', { documentId: added!.id }, added!.id);
    await auditCertificate(tx, actor.userId, added!.id, 'issued', {
      metadata: { replaces: old.id, change: asked.id },
    });
    return data.decision;
  });
}

export async function listWaitingChanges(db: Database, actor: Actor) {
  authorise(actor, 'eligibility:approve');
  const rows = await changeRows(db).where(
    eq(requestState(certificateChange.approvalRequestId), 'waiting'),
  );
  return Promise.all(
    rows.map(async (row) => ({ ...row, involved: (await partOf(db, row)).has(actor.userId) })),
  );
}

/** Tries again after a failure. Someone should first have looked at the reason. */
export async function retryCertificate(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'certificate:prepare');
  requireCertificates();
  const data = parse(z.object({ certificate: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(certificate)
      .where(eq(certificate.id, data.certificate))
      .for('update');
    if (!row || !canRetry(row)) throw new EventError('not_open');
    await tx
      .update(certificate)
      .set({ status: 'waiting', attempts: 0, lastError: null })
      .where(eq(certificate.id, row.id));
    await enqueue(tx, 'document.create', { documentId: row.id });
    await auditCertificate(tx, actor.userId, row.id, 'retried', {
      metadata: { error: row.lastError },
    });
  });
}

/** What the owner of a certificate sees. The reason for a withdrawal is between Education and the approver. */
const ownView = ({ id, number, name, eventTitle, startsAt, issuedAt, ...row }: CertificateRow) => ({
  id,
  number,
  name,
  eventTitle,
  startsAt,
  issuedAt,
  state: row.revokedAt
    ? row.replacedBy
      ? ('replaced' as const)
      : ('withdrawn' as const)
    : row.status === 'ready'
      ? ('valid' as const)
      : ('waiting' as const),
  replacedBy: row.replacedBy,
  replaces: row.replaces,
  fileId: row.revokedAt ? null : row.fileId,
});
export type OwnCertificate = ReturnType<typeof ownView>;

export async function listOwnCertificates(db: Database, actor: Actor) {
  authorise(actor, 'own_certificate:view');
  const rows = await findRows(db)
    .where(eq(memberOwner, actor.userId))
    .orderBy(desc(certificate.issuedAt));
  return rows.map(ownView);
}
/** For the private page of someone without an account. The file number is of no use there, so it stays out. */
export async function listGuestCertificates(db: Database, token: unknown) {
  const guestId = readGuestToken(token);
  if (!guestId) return [];
  const rows = await findRows(db)
    .where(eq(registration.guestId, guestId))
    .orderBy(desc(certificate.issuedAt));
  return rows.map(ownView).map(({ fileId, ...row }) => ({ ...row, canOpen: fileId !== null }));
}
/** The valid certificate of the person that a private link belongs to, and never another. */
export async function readGuestCertificate(
  db: Database,
  token: unknown,
  storage = createStorage(getEnv()),
) {
  const guestId = readGuestToken(token);
  if (!guestId || !(await withinLimit(db, 'guestLink', guestId))) return null;
  const [row] = await db
    .select({ id: certificate.id, file: storedFile })
    .from(certificate)
    .innerJoin(registration, eq(registration.id, certificate.registrationId))
    .innerJoin(storedFile, eq(storedFile.id, certificate.fileId))
    .where(
      and(
        eq(registration.guestId, guestId),
        isNull(certificate.revokedAt),
        isNull(storedFile.removedAt),
      ),
    );
  const body = row && (await storage.get(row.file.storageKey));
  if (!body || sha256(body) !== row.file.releasedSha256) return null;
  await auditCertificate(db, null, row.id, 'opened_by_guest', { metadata: { file: row.file.id } });
  return { body, name: row.file.originalName };
}
