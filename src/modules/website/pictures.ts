import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import { storedFile, user, websitePicture } from '@/platform/database/schema';
import { sizeOf, wideCopy } from '@/platform/files/inspect';
import { removeFile } from '@/platform/files/retention';
import { receiveUpload, sha256, type UploadProblem } from '@/platform/files/upload';
import { decide, type Actor } from '@/platform/permissions/policy';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { withoutHidden } from '@/website/pages/rich';
import { ownPicture } from '@/website/pictures/own';
import { addedPicture, isAdded, type CopySize, type Picture } from '@/website/pictures/pictures';
import { WebsiteError } from './errors';
import { picturesIn, type Content, type SubjectId } from './subjects';

function allow(actor: Actor) {
  if (decide(actor, 'website:edit') !== 'allowed') throw new WebsiteError('not_allowed');
}

const words = (longest: number) =>
  z
    .string()
    .transform((value) => withoutHidden(value).replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(1).max(longest));
const details = z.object({ description: words(300), agreed: z.literal('yes') });

/**
 * Takes a picture into quarantine, with what it shows. It can be used once the worker has checked it. `agreed` says that
 * the people in it agree to be on the website, or that there is nobody in it.
 */
export async function addPicture(
  db: Database,
  actor: Actor,
  {
    name,
    bytes,
    ...typed
  }: { name: string; bytes: Uint8Array; description: unknown; agreed: unknown },
  storage?: PrivateStorage,
): Promise<{ id: string } | { problem: UploadProblem | 'invalid_input' }> {
  if (decide(actor, 'website:edit') !== 'allowed') return { problem: 'not_allowed' };
  const read = details.safeParse(typed);
  if (!read.success) return { problem: 'invalid_input' };
  const received = await receiveUpload(
    db,
    actor,
    { kind: 'website_picture', name, bytes },
    storage,
  );
  if (!received.ok) return { problem: received.problem };
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(websitePicture)
      .values({ fileId: received.fileId, description: read.data.description })
      .returning({ id: websitePicture.id });
    await audit(tx, actor, 'picture_added', row!.id);
    return { id: row!.id };
  });
}

const audit = (tx: Transaction, actor: Actor, action: string, id: string, reason?: string) =>
  recordAudit(tx, {
    actorId: actor.userId,
    action: `website.${action}`,
    targetType: 'website_picture',
    targetId: id,
    reason,
  });

const measured = and(
  eq(storedFile.scanStatus, 'clean'),
  isNull(storedFile.removedAt),
  sql`${websitePicture.width} is not null`,
);

/**
 * After the check of a file: writes down how large the picture is. Safe to repeat, and nothing for other files. The check
 * can be over before `addPicture` has saved its own row. It then fails, so that the queue tries again.
 */
export function createPictureMeasure(db: Database, storage: PrivateStorage) {
  return async (fileId: string) => {
    const [row] = await db
      .select({ id: websitePicture.id, width: websitePicture.width, key: storedFile.storageKey })
      .from(storedFile)
      .leftJoin(websitePicture, eq(websitePicture.fileId, storedFile.id))
      .where(
        and(
          eq(storedFile.id, fileId),
          eq(storedFile.kind, 'website_picture'),
          eq(storedFile.scanStatus, 'clean'),
          isNull(storedFile.removedAt),
        ),
      );
    if (!row || row.width !== null) return;
    if (!row.id) throw new Error('The picture of this file is not saved yet');
    const bytes = await storage.get(row.key);
    if (!bytes) return;
    await db
      .update(websitePicture)
      .set(await sizeOf(bytes))
      .where(eq(websitePicture.id, row.id));
  };
}

/** The added pictures with these numbers that are ready to be shown. It asks for no permission and tells no more. */
export async function readPictures(db: Executor, ids: readonly string[]): Promise<Picture[]> {
  const asked = [...new Set(ids.filter(isAdded))];
  if (!asked.length) return [];
  const rows = await db
    .select({
      id: websitePicture.id,
      description: websitePicture.description,
      width: websitePicture.width,
      height: websitePicture.height,
    })
    .from(websitePicture)
    .innerJoin(storedFile, eq(storedFile.id, websitePicture.fileId))
    .where(and(inArray(websitePicture.id, asked), measured));
  return rows.map(({ width, height, ...row }) =>
    addedPicture({ ...row, width: width!, height: height! }),
  );
}

/** Refuses to publish a picture that is still being checked, was erased or never existed. */
export async function checkPictures(db: Executor, id: SubjectId, content: Content) {
  const used = picturesIn(id, content);
  const ready = new Set(
    (
      await readPictures(
        db,
        used.map(([, one]) => one),
      )
    ).map((one) => one.id),
  );
  const wrong = used.filter(([, one]) => !ready.has(one) && !ownPicture(one));
  if (wrong.length)
    throw new WebsiteError(
      'picture',
      wrong.map(([place]) => place),
    );
}

const lock = 72419101;
/** Pages may be published side by side, but not while a picture is being erased. */
export const holdPictures = (tx: Transaction) =>
  tx.execute(sql`select pg_advisory_xact_lock_shared(${lock})`);

/** What visitors read now, as one table: the newest version of each page. */
const current = sql`(select distinct on (page) page, words from website_version order by page, version desc)`;

/** Which published pages and which drafts use each added picture. */
async function placesOf(db: Executor) {
  const { rows } = await db.execute<{ page: string; draft: boolean; picture: string }>(sql`
    select distinct page, draft, picture #>> '{}' as picture
    from (
      select page, false as draft, words from ${current} as published
      union all
      select page, true, words from website_draft
    ) as shown, jsonb_path_query(words, '$.**.picture') as picture`);
  return rows.filter(({ picture }) => isAdded(picture ?? ''));
}

/** Every added picture, the newest first. */
export async function listPictures(db: Database, actor: Actor) {
  allow(actor);
  const rows = await db
    .select({
      id: websitePicture.id,
      description: websitePicture.description,
      width: websitePicture.width,
      height: websitePicture.height,
      status: storedFile.scanStatus,
      refusal: storedFile.refusal,
      removedAt: storedFile.removedAt,
      addedAt: websitePicture.createdAt,
      addedBy: user.name,
    })
    .from(websitePicture)
    .innerJoin(storedFile, eq(storedFile.id, websitePicture.fileId))
    .leftJoin(user, eq(user.id, storedFile.uploadedBy))
    .where(sql`${storedFile.removedAt} is null or ${storedFile.scanStatus} = 'rejected'`)
    .orderBy(desc(websitePicture.createdAt), websitePicture.id);
  const places = await placesOf(db);
  return rows.map(({ width, height, status, removedAt, ...row }) => ({
    ...row,
    state:
      status === 'rejected'
        ? ('refused' as const)
        : width === null
          ? ('checking' as const)
          : ('ready' as const),
    picture:
      width !== null && height !== null && !removedAt
        ? addedPicture({ id: row.id, description: row.description, width, height })
        : undefined,
    width,
    height,
    published: places.filter((one) => one.picture === row.id && !one.draft).map(({ page }) => page),
    drafts: places.filter((one) => one.picture === row.id && one.draft).map(({ page }) => page),
  }));
}

function readInput<Shape extends z.ZodType>(shape: Shape, input: unknown): z.output<Shape> {
  const read = shape.safeParse(input);
  if (!read.success) throw new WebsiteError('invalid_input');
  return read.data;
}

/** Changes what the library says about a picture. Pages keep the words that they were published with. */
export async function describePicture(db: Database, actor: Actor, input: unknown) {
  allow(actor);
  const { id, description } = readInput(z.object({ id: z.uuid(), description: words(300) }), input);
  await db.transaction(async (tx) => {
    const rows = await tx
      .update(websitePicture)
      .set({ description })
      .where(eq(websitePicture.id, id))
      .returning({ id: websitePicture.id });
    if (!rows.length) throw new WebsiteError('not_found');
    await audit(tx, actor, 'picture_described', id);
  });
}

/** Closes a picture at once and queues its erasure, unless visitors see it on a page now. */
export async function erasePicture(db: Database, actor: Actor, input: unknown) {
  allow(actor);
  const { id, reason } = readInput(z.object({ id: z.uuid(), reason: words(200) }), input);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${lock})`);
    const [row] = await tx
      .select({ fileId: websitePicture.fileId })
      .from(websitePicture)
      .where(eq(websitePicture.id, id));
    if (!row) throw new WebsiteError('not_found');
    if ((await placesOf(tx)).some(({ picture, draft }) => picture === id && !draft))
      throw new WebsiteError('in_use');
    if (!(await removeFile(tx, actor.userId, row.fileId, reason)))
      throw new WebsiteError('not_found');
    await audit(tx, actor, 'picture_erased', id, reason);
  });
}

/**
 * A copy of an added picture. Visitors get it only while a published page shows it. Whoever edits the website gets it
 * from the moment it passed the check.
 */
export async function readPictureCopy(
  db: Database,
  actor: Actor | null,
  id: string,
  size: CopySize,
  storage: PrivateStorage = createStorage(getEnv()),
): Promise<Uint8Array | null> {
  if (!isAdded(id)) return null;
  const [row] = await db
    .select({ key: storedFile.storageKey, sha256: storedFile.releasedSha256 })
    .from(websitePicture)
    .innerJoin(storedFile, eq(storedFile.id, websitePicture.fileId))
    .where(and(eq(websitePicture.id, id), measured));
  if (!row) return null;
  if (decide(actor, 'website:edit') !== 'allowed') {
    const { rows } = await db.execute(sql`
      select 1 from ${current} as published
      where jsonb_path_exists(words, '$.**.picture ? (@ == $id)', ${JSON.stringify({ id })}::jsonb)
      limit 1`);
    if (!rows.length) return null;
  }
  const body = await storage.get(row.key);
  return body && sha256(body) === row.sha256 ? wideCopy(body, size) : null;
}
