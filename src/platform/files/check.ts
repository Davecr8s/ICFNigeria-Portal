import { and, eq, isNull } from 'drizzle-orm';
import { recordAudit } from '../audit/record';
import type { Database } from '../database/client';
import { storedFile } from '../database/schema';
import { JobError } from '../jobs/run';
import { queueMessage } from '../messages/queue';
import type { PrivateStorage } from '../storage/storage';
import { inspect, rebuildImage } from './inspect';
import { kindRules, type FileType, type Refusal } from './kinds';
import type { FileScanner } from './scanner';
import { quarantineKey, sha256 } from './upload';

/**
 * Checks one quarantined file, then releases or erases it. Safe to repeat at any point: the result is
 * decided once, in the row, and the copies are tidied up afterwards.
 */
export function createFileCheck(db: Database, storage: PrivateStorage, scanner: FileScanner) {
  return async ({ fileId }: { fileId: string }): Promise<string> => {
    const [file] = await db.select().from(storedFile).where(eq(storedFile.id, fileId));
    if (!file?.kind) return 'nothing_to_check';
    const quarantine = quarantineKey(file.id);
    if (file.scanStatus !== 'pending' || file.removedAt) {
      await storage.delete(quarantine); // An earlier attempt stopped before this.
      return 'already_checked';
    }

    const bytes = await storage.get(quarantine);
    if (!bytes) throw new JobError('file_missing');
    if (sha256(bytes) !== file.sha256) throw new JobError('file_changed');

    const type = file.contentType as FileType;
    let refusal: Refusal | null =
      (await scanner.scan(bytes)) === 'infected' ? 'unsafe' : await inspect(bytes, type);
    let released = { type, body: bytes };
    const { rebuild, quiet } = kindRules[file.kind];
    if (!refusal && rebuild) {
      try {
        released = await rebuildImage(bytes, rebuild === 'large' ? type : undefined);
      } catch {
        refusal = 'damaged';
      }
    }
    if (!refusal) await storage.put(file.storageKey, released.body);

    const decided = await db.transaction(async (tx) => {
      const now = new Date();
      const rows = await tx
        .update(storedFile)
        .set(
          refusal
            ? {
                scanStatus: 'rejected',
                refusal,
                checkedAt: now,
                removedAt: now,
                removeReason: 'Refused by the file check',
              }
            : {
                scanStatus: 'clean',
                checkedAt: now,
                releasedType: released.type,
                releasedSize: released.body.byteLength,
                releasedSha256: sha256(released.body),
              },
        )
        .where(
          and(
            eq(storedFile.id, file.id),
            eq(storedFile.scanStatus, 'pending'),
            isNull(storedFile.removedAt),
          ),
        )
        .returning({ id: storedFile.id });
      if (!rows.length) return false;
      await recordAudit(tx, {
        actorId: null,
        action: refusal ? 'file.refused' : 'file.released',
        targetType: 'file',
        targetId: file.id,
        metadata: { kind: file.kind, ...(refusal && { refusal }) },
      });
      if (file.uploadedBy && !quiet)
        await queueMessage(tx, {
          kind: refusal ? 'file.refused' : 'file.ready',
          to: file.uploadedBy,
          about: ['file', file.id],
          key: file.id,
        });
      return true;
    });
    await storage.delete(quarantine);
    return decided ? (refusal ?? 'released') : 'already_checked';
  };
}
