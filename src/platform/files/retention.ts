import { and, eq, isNull, lt } from 'drizzle-orm';
import { recordAudit } from '../audit/record';
import type { Database, Transaction } from '../database/client';
import { storedFile } from '../database/schema';
import { enqueue } from '../jobs/client';
import type { PrivateStorage } from '../storage/storage';
import { fileKinds, type FileKind } from './kinds';
import { quarantineKey } from './upload';

/**
 * How long each kind is kept after it was added. Null means not decided: ICF Nigeria's privacy lead must
 * sign off each period first (D21), and until then nothing is removed on a schedule.
 */
export const keepDays: Readonly<Record<FileKind, number | null>> = {
  credential: null,
  headshot: null,
  minutes: null,
  finance_evidence: null,
  receipt: null,
  certificate: null,
  import_source: null,
  history_source: null,
  bank_statement: null,
  payout_report: null,
  event_image: null,
  attendance_report: null,
  certificate_signature: null,
  credit_evidence: null,
  handover_evidence: null,
  member_resource: null,
  website_picture: null,
};

/** Files past their approved period. Empty while every period is undecided. */
export async function filesPastPeriod(
  db: Database,
  periods: Readonly<Record<FileKind, number | null>> = keepDays,
  now = Date.now(),
): Promise<string[]> {
  const due: string[] = [];
  for (const kind of fileKinds) {
    const days = periods[kind];
    if (days === null) continue;
    const rows = await db
      .select({ id: storedFile.id })
      .from(storedFile)
      .where(
        and(
          eq(storedFile.kind, kind),
          isNull(storedFile.removedAt),
          lt(storedFile.createdAt, new Date(now - days * 86_400_000)),
        ),
      );
    due.push(...rows.map((row) => row.id));
  }
  return due;
}

/** Closes a file at once and queues its erasure. The row stays, to show that it existed and why it went. */
export async function removeFile(
  tx: Transaction,
  actorId: string | null,
  fileId: string,
  reason: string,
): Promise<boolean> {
  if (!reason.trim()) throw new Error('Removing a file needs a reason');
  const rows = await tx
    .update(storedFile)
    .set({ removedAt: new Date(), removeReason: reason.trim() })
    .where(and(eq(storedFile.id, fileId), isNull(storedFile.removedAt)))
    .returning({ kind: storedFile.kind });
  if (!rows.length) return false;
  await enqueue(tx, 'file.erase', { fileId }, fileId);
  await recordAudit(tx, {
    actorId,
    action: 'file.removed',
    targetType: 'file',
    targetId: fileId,
    reason: reason.trim(),
    metadata: { kind: rows[0]!.kind },
  });
  return true;
}

export function createFileErase(db: Database, storage: PrivateStorage) {
  return async ({ fileId }: { fileId: string }): Promise<string> => {
    const [file] = await db.select().from(storedFile).where(eq(storedFile.id, fileId));
    if (!file?.removedAt) return 'still_in_use';
    await storage.delete(quarantineKey(file.id));
    await storage.delete(file.storageKey);
    return 'erased';
  };
}
