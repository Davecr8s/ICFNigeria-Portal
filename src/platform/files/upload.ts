import { createHash, randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { recordAudit } from '../audit/record';
import { withinLimit } from '../auth/limits';
import { getEnv } from '../config/env';
import type { Database } from '../database/client';
import { storedFile } from '../database/schema';
import { enqueue } from '../jobs/client';
import { decide, type Actor } from '../permissions/policy';
import { createStorage, storageReady, type PrivateStorage } from '../storage/storage';
import { detectType, extensionMatches } from './inspect';
import { fileKinds, kindRules, type FileKind } from './kinds';
import { safeName } from './names';
import { scannerReady } from './scanner';

export const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
export const quarantineKey = (fileId: string) => `quarantine/${fileId}`;

export type UploadProblem =
  'not_allowed' | 'unavailable' | 'empty' | 'too_large' | 'wrong_type' | 'too_many';
export type UploadResult = { ok: true; fileId: string } | { ok: false; problem: UploadProblem };

/** Kinds this person may add. */
export const uploadKinds = (actor: Actor) =>
  fileKinds.filter((kind) => {
    const { upload } = kindRules[kind];
    return upload !== null && decide(actor, upload) === 'allowed';
  });

/** Real files need both real storage and a real scanner. Without either, nothing is accepted. */
export const uploadsReady = () => storageReady(getEnv()) && scannerReady(getEnv());

/**
 * Puts a file into quarantine and queues its check. Nobody can open it until the worker has let it out.
 * The feature that asked for it then links it to its own record.
 */
export async function receiveUpload(
  db: Database,
  actor: Actor,
  input: { kind: FileKind; name: string; bytes: Uint8Array },
  storage?: PrivateStorage,
): Promise<UploadResult> {
  const refuse = (problem: UploadProblem): UploadResult => ({ ok: false, problem });
  const { kind, name, bytes } = input;
  if (!uploadKinds(actor).includes(kind)) return refuse('not_allowed');
  const closed =
    (kind === 'import_source' && getEnv().IMPORTS_MODE !== 'open') ||
    (kind === 'history_source' && getEnv().HISTORY_MODE !== 'open') ||
    (kind === 'minutes' && getEnv().MINUTES_MODE !== 'open') ||
    (kind === 'handover_evidence' && getEnv().HANDOVER_MODE === 'closed') ||
    (kind === 'member_resource' && getEnv().RESOURCES_MODE !== 'open');
  if (!uploadsReady() || closed) return refuse('unavailable');
  if (!(await withinLimit(db, 'upload', actor.userId))) return refuse('too_many');
  const rule = kindRules[kind];
  if (bytes.byteLength === 0) return refuse('empty');
  if (bytes.byteLength > rule.maxBytes) return refuse('too_large');
  const type = detectType(bytes);
  if (!type || !rule.types.includes(type) || !extensionMatches(name, type))
    return refuse('wrong_type');

  const target = storage ?? createStorage(getEnv());
  const fileId = randomUUID();
  await target.put(quarantineKey(fileId), bytes);
  try {
    await db.transaction(async (tx) => {
      await tx.insert(storedFile).values({
        id: fileId,
        kind,
        storageKey: `files/${kind}/${randomUUID()}`,
        originalName: safeName(name, type),
        contentType: type,
        byteSize: bytes.byteLength,
        sha256: sha256(bytes),
        uploadedBy: actor.userId,
      });
      await enqueue(tx, 'file.check', { fileId }, fileId);
      await recordAudit(tx, {
        actorId: actor.userId,
        action: 'file.uploaded',
        targetType: 'file',
        targetId: fileId,
        metadata: { kind, bytes: bytes.byteLength },
      });
    });
  } catch (error) {
    await target.delete(quarantineKey(fileId)).catch(() => undefined);
    throw error;
  }
  return { ok: true, fileId };
}

/** The person's own recent uploads, for showing whether each has been checked. */
export async function listOwnUploads(db: Database, actor: Actor) {
  return db
    .select({
      id: storedFile.id,
      kind: storedFile.kind,
      name: storedFile.originalName,
      status: storedFile.scanStatus,
      refusal: storedFile.refusal,
      createdAt: storedFile.createdAt,
    })
    .from(storedFile)
    .where(eq(storedFile.uploadedBy, actor.userId))
    .orderBy(desc(storedFile.createdAt))
    .limit(20);
}
