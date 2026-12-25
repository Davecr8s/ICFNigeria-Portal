import { randomUUID } from 'node:crypto';
import { decideRule, listWaitingRules, proposeRule } from '@/modules/education';
import type { Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

/** An invented rule, asked for by one person and approved by another. The real one is undecided (D11). */
export async function approvedRule(
  db: Database,
  asker: Actor,
  approver: Actor,
  minutes = 45,
  counts: 'scheduled' | 'all' = 'scheduled',
  name = `Invented rule ${randomUUID().slice(0, 8)}`,
): Promise<string> {
  const rule = await proposeRule(db, asker, { name, minutes, counts, reason: 'For a test' });
  const { request } = (await listWaitingRules(db, approver)).find((one) => one.id === rule)!;
  await decideRule(db, approver, { request, decision: 'approved', reason: 'For a test' });
  return rule;
}
