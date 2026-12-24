'use server';
import { auditRefusal, requireActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { createFileLink, decideFile } from '@/platform/files/access';

export type DownloadState = { href?: string; error?: string };

/** Makes a link that works for two minutes in this session only. The download decides again. */
export async function downloadAction(_: DownloadState, form: FormData): Promise<DownloadState> {
  const actor = await requireActor();
  const fileId = String(form.get('file'));
  const { decision } = await decideFile(getDatabase(), actor, fileId);
  if (decision === 'allowed') return { href: createFileLink(actor, fileId) };
  await auditRefusal(actor, 'file', fileId);
  return { error: 'This file is not available.' };
}
