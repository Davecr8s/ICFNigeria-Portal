import type { Transaction } from '../database/client';
import { decide, recentlyConfirmed, type Actor, type Permission } from '../permissions/policy';
import { recordAudit } from './record';

/**
 * The only way to produce an export (used from P22). It checks the person, a recent confirmation and a
 * reason, and records the export in the transaction that reads the rows.
 */
export async function exportRows<Row>(
  tx: Transaction,
  actor: Actor,
  request: {
    name: string;
    permission: Permission;
    reason: string;
    /** Names and statuses of the filter only. Never what a person typed into a search box. */
    filter: Record<string, string>;
  },
  read: (tx: Transaction) => Promise<Row[]>,
): Promise<Row[]> {
  const reason = request.reason.trim();
  if (decide(actor, request.permission) !== 'allowed') throw new Error('Export refused');
  if (!recentlyConfirmed(actor)) throw new Error('Export needs a recent confirmation');
  if (!reason) throw new Error('Export needs a reason');
  const rows = await read(tx);
  await recordAudit(tx, {
    actorId: actor.userId,
    action: 'export.created',
    targetType: 'export',
    targetId: request.name,
    reason,
    metadata: { ...request.filter, rows: rows.length },
  });
  return rows;
}
