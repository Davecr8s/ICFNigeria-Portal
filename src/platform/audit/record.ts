import type { Executor } from '../database/client';
import { auditEvent } from '../database/schema';

export interface AuditEntry {
  /** null when the system itself acted. */
  actorId: string | null;
  /** Dotted past-tense name, for example `session.created`. */
  action: string;
  targetType: string;
  targetId: string;
  reason?: string;
  /** Ids, statuses and counts only. Never secrets, document contents or contact details. */
  metadata?: Record<string, string | number | boolean | null>;
}

/** Pass the transaction that makes the change, so both commit or neither does. */
export async function recordAudit(executor: Executor, entry: AuditEntry): Promise<void> {
  await executor.insert(auditEvent).values(entry);
}
