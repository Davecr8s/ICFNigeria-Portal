import { APIError } from 'better-auth/api';
import { and, desc, eq, gt, ne, sql } from 'drizzle-orm';
import { recordAudit } from '../audit/record';
import { getDatabase } from '../database/client';
import { session } from '../database/schema';
import type { Actor } from '../permissions/policy';
import { getAuth } from './auth';
import { clearLimit, withinLimit } from './limits';

export type AccountResult = 'ok' | 'wrong' | 'too_many' | 'code_used' | 'weak';

const own = (actor: Actor, action: string, metadata?: Record<string, number>) => ({
  actorId: actor.userId,
  action,
  targetType: 'user',
  targetId: actor.userId,
  metadata,
});

/** Runs a library check that uses a password or code, and names what went wrong. */
async function attempt(actor: Actor, work: () => Promise<unknown>): Promise<AccountResult> {
  const db = getDatabase();
  if (!(await withinLimit(db, 'password', actor.userId))) return 'too_many';
  try {
    await work();
  } catch (error) {
    if (!(error instanceof APIError) || error.statusCode >= 500) throw error;
    const code = error.body?.code ?? '';
    if (error.statusCode === 429) return 'too_many';
    if (code === 'CODE_ALREADY_USED') return 'code_used';
    if (code.startsWith('PASSWORD_TOO')) return 'weak';
    await recordAudit(db, own(actor, 'identity.check_failed'));
    return 'wrong';
  }
  await clearLimit(db, 'password', actor.userId);
  return 'ok';
}

/** Proves again who is using this session: the password, and a code if two-step verification is on. */
export async function confirmIdentity(
  actor: Actor,
  headers: Headers,
  input: { password: string; code: string },
): Promise<AccountResult> {
  const { api } = getAuth();
  const result = await attempt(actor, async () => {
    await api.verifyPassword({ headers, body: { password: input.password } });
    if (actor.mfaEnabled) await api.verifyTOTP({ headers, body: { code: input.code } });
  });
  if (result !== 'ok') return result;
  await getDatabase().transaction(async (tx) => {
    await tx
      .update(session)
      .set({ reauthenticatedAt: new Date() })
      .where(eq(session.id, actor.sessionId));
    await recordAudit(tx, own(actor, 'identity.confirmed'));
  });
  return 'ok';
}

/** Changes the password and ends every other session. */
export async function changePassword(
  actor: Actor,
  headers: Headers,
  input: { currentPassword: string; newPassword: string },
): Promise<AccountResult> {
  const result = await attempt(actor, () =>
    getAuth().api.changePassword({ headers, body: { ...input, revokeOtherSessions: false } }),
  );
  if (result !== 'ok') return result;
  await recordAudit(getDatabase(), own(actor, 'password.changed'));
  await endOtherSessions(actor);
  return 'ok';
}

/** Replaces the backup codes. The old ones stop working. */
export async function replaceBackupCodes(actor: Actor, headers: Headers, password: string) {
  let codes: string[] = [];
  const result = await attempt(actor, async () => {
    const response = await getAuth().api.generateBackupCodes({ headers, body: { password } });
    codes = response.backupCodes;
  });
  if (result === 'ok')
    await recordAudit(getDatabase(), own(actor, 'two_step.backup_codes_replaced'));
  return { result, codes };
}

export async function listOwnSessions(actor: Actor) {
  const rows = await getDatabase()
    .select({ id: session.id, startedAt: session.createdAt, userAgent: session.userAgent })
    .from(session)
    .where(and(eq(session.userId, actor.userId), gt(session.expiresAt, sql`now()`)))
    .orderBy(desc(session.createdAt))
    .limit(50);
  return rows.map((row) => ({ ...row, current: row.id === actor.sessionId }));
}

/** Only the person's own: someone else's session id ends nothing. */
export async function endOwnSession(actor: Actor, sessionId: string): Promise<void> {
  await getDatabase().transaction(async (tx) => {
    const ended = await tx
      .delete(session)
      .where(and(eq(session.id, sessionId), eq(session.userId, actor.userId)))
      .returning({ id: session.id });
    if (ended.length)
      await recordAudit(tx, {
        actorId: actor.userId,
        action: 'session.ended',
        targetType: 'session',
        targetId: sessionId,
      });
  });
}

export async function endOtherSessions(actor: Actor): Promise<void> {
  await getDatabase().transaction(async (tx) => {
    const ended = await tx
      .delete(session)
      .where(and(eq(session.userId, actor.userId), ne(session.id, actor.sessionId)))
      .returning({ id: session.id });
    if (ended.length)
      await recordAudit(tx, own(actor, 'session.others_ended', { sessions: ended.length }));
  });
}
