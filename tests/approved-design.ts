import { randomUUID } from 'node:crypto';
import { decideDesign, listWaitingDesigns, proposeDesign } from '@/modules/education';
import type { Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

/** Invented words, asked for by one person and approved by another. The real ones are undecided (D11, D22). */
export async function approvedDesign(
  db: Database,
  asker: Actor,
  approver: Actor,
  more: Record<string, string> = {},
): Promise<string> {
  const design = await proposeDesign(db, asker, {
    name: `Invented design ${randomUUID().slice(0, 8)}`,
    title: 'Invented certificate',
    lead: 'This invented paper says that',
    statement: 'came to',
    minutes: 'hide',
    reason: 'For a test',
    ...more,
  });
  const { request } = (await listWaitingDesigns(db, approver)).find((one) => one.id === design)!;
  await decideDesign(db, approver, { request, decision: 'approved', reason: 'For a test' });
  return design;
}
