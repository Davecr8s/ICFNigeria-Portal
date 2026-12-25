import { and, eq, isNull } from 'drizzle-orm';
import type { Executor } from '../database/client';
import { storedFile } from '../database/schema';
import type { Actor } from '../permissions/policy';
import type { PrivateStorage } from '../storage/storage';
import { readText } from './inspect';
import type { FileKind } from './kinds';
import { sha256 } from './upload';

/** The checked text of a file that this person added, or why it cannot be used. */
export async function readOwnText(
  db: Executor,
  actor: Actor,
  id: string,
  kind: FileKind,
  storage: PrivateStorage,
) {
  const [file] = await db
    .select()
    .from(storedFile)
    .where(
      and(
        eq(storedFile.id, id),
        eq(storedFile.kind, kind),
        eq(storedFile.uploadedBy, actor.userId),
        isNull(storedFile.removedAt),
      ),
    );
  if (!file) return 'invalid_file' as const;
  if (file.scanStatus !== 'clean') return 'file_not_ready' as const;
  const bytes = await storage.get(file.storageKey);
  if (!bytes || sha256(bytes) !== file.releasedSha256) return 'invalid_file' as const;
  return { file, text: readText(bytes) ?? '' };
}
