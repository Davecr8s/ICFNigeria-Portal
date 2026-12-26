import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  changePassword,
  confirmIdentity,
  endOtherSessions,
  endOwnSession,
  listOwnSessions,
  replaceBackupCodes,
} from '@/platform/auth/account';
import { sessionTime } from '@/platform/auth/session-time';
import { withinLimit } from '@/platform/auth/limits';
import { assertNoTestIdentities } from '@/platform/auth/test-identity';
import { exportRows } from '@/platform/audit/export';
import { storedLink } from '@/platform/auth/links';
import { getDatabase } from '@/platform/database/client';
import * as schema from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import { getDelegatedPermissions } from '@/platform/permissions/delegations';
import { decideRecord, recordKinds, type RecordKind } from '@/platform/permissions/records';
import { roles } from '@/platform/permissions/roles';
import { createSampleAccounts, createSampleRecords } from '../../scripts/sample-data';
import { actorWith } from '../actor';
import { totp } from '../totp';
import {
  actionsAbout,
  browser,
  createPerson,
  enrol,
  lastEmailTo,
  password,
  sessionsOf,
  signIn,
} from './people';

const db = getDatabase();
const { auditEvent, rateLimit, session, user } = schema;

beforeAll(async () => {
  await createSampleAccounts(db, 'not-a-usable-hash');
  await createSampleRecords(db);
});
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

describe('two-step verification', () => {
  it('asks for a code at sign-in, and refuses a wrong or repeated one', async () => {
    const person = await createPerson('finance_director');
    const { uri, code } = await enrol(person.email);
    const next = await signIn(person.email);
    expect(await next.session()).toBeNull();

    expect((await next.post('/two-factor/verify-totp', { code: '000000' })).status).toBe(401);
    const reused = await next.post('/two-factor/verify-totp', { code });
    expect([reused.status, reused.body.code]).toEqual([401, 'CODE_ALREADY_USED']);
    expect(await next.session()).toBeNull();

    const right = await next.post('/two-factor/verify-totp', { code: totp(uri, 1) });
    expect(right.status).toBe(200);
    expect((await next.session())?.user.id).toBe(person.id);
    const rows = await sessionsOf(person.id);
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.mfaVerifiedAt && row.reauthenticatedAt)).toBe(true);
    expect(await actionsAbout(person.id)).toEqual(
      expect.arrayContaining(['two_step.enabled', 'two_step.failed']),
    );
  });

  it('ends browsers that signed in before it was switched on', async () => {
    const person = await createPerson('secretary');
    const old = await signIn(person.email);
    expect(await old.session()).not.toBeNull();
    const { client } = await enrol(person.email);
    expect(await old.session()).toBeNull();
    expect(await client.session()).not.toBeNull();
  });

  it('accepts each backup code once', async () => {
    const person = await createPerson('it_admin');
    const { backupCodes } = await enrol(person.email);
    const first = await signIn(person.email);
    const code = backupCodes[0]!;
    expect((await first.post('/two-factor/verify-backup-code', { code })).status).toBe(200);
    const second = await signIn(person.email);
    expect((await second.post('/two-factor/verify-backup-code', { code })).status).toBe(401);
    // Even after the short memory of used codes has passed.
    await db.delete(rateLimit).where(sql`${rateLimit.key} like 'portal:usedCode:%'`);
    expect((await second.post('/two-factor/verify-backup-code', { code })).status).toBe(401);
    expect(await second.session()).toBeNull();
    expect(await actionsAbout(person.id)).toContain('two_step.backup_code_used');
  });

  it('refuses to trust a device, and to check a code without a session', async () => {
    const person = await createPerson('president');
    const { uri } = await enrol(person.email);
    const next = await signIn(person.email);
    const code = totp(uri, 1);
    for (const option of ['trustDevice', 'disableSession'])
      expect(
        (await next.post('/two-factor/verify-totp', { code, [option]: true })).status,
        option,
      ).toBe(400);
    expect(await next.session()).toBeNull();
  });

  it('limits code guesses for the account, even from different addresses', async () => {
    const person = await createPerson('member');
    const { client } = await enrol(person.email);
    const actor = actorWith(['member'], { userId: person.id });
    // Signed in already, where the library itself sets no limit for the account.
    const results: string[] = [];
    for (let i = 0; i < 11; i += 1) {
      await db.delete(rateLimit).where(sql`${rateLimit.key} like 'portal:password:%'`);
      results.push(
        await confirmIdentity(actor, client.headers(), { password, code: String(100000 + i) }),
      );
    }
    expect(results.slice(0, 9)).toEqual(Array(9).fill('wrong'));
    expect(results.at(-1)).toBe('too_many');
  });
});

describe('passwords and sessions', () => {
  it('blocks an account for 15 minutes after three wrong passwords, from any address', async () => {
    const person = await createPerson('member');
    for (let i = 0; i < 3; i += 1)
      expect(
        (
          await browser().post('/sign-in/email', {
            email: person.email,
            password: 'wrong-password',
          })
        ).status,
      ).toBe(401);
    const blocked = await browser().post('/sign-in/email', { email: person.email, password });
    expect(blocked.status).toBe(429);

    const wait = async (minutes: number) => {
      await db.execute(
        sql`update rate_limit set last_request = last_request - ${minutes * 60_000}::bigint where key like 'portal:signIn:%'`,
      );
      return (await browser().post('/sign-in/email', { email: person.email, password })).status;
    };
    expect(await wait(14)).toBe(429);
    expect(await wait(1.1)).toBe(200);
    expect(await actionsAbout(person.id)).toContain('sign_in.failed');
  });

  it('counts parallel attempts exactly', async () => {
    const results = await Promise.all(
      Array.from({ length: 25 }, () => withinLimit(db, 'signIn', 'parallel@example.test')),
    );
    expect(results.filter(Boolean)).toHaveLength(3);
  });

  it('resets a password once, ends every session, and gives strangers the same answer', async () => {
    const person = await createPerson('member');
    const old = await signIn(person.email);
    const known = await browser().post('/request-password-reset', { email: person.email });
    const unknown = await browser().post('/request-password-reset', { email: 'no@example.test' });
    expect(known).toEqual(unknown);
    await expect.poll(() => lastEmailTo(person.email)).toContain('/reset-password?token=');
    const token = (await lastEmailTo(person.email)).match(/token=(\w+)/)![1]!;
    const newPassword = 'another-synthetic-password';
    expect((await browser().post('/reset-password', { token, newPassword: 'short' })).status).toBe(
      400,
    );
    expect((await browser().post('/reset-password', { token, newPassword })).status).toBe(200);
    expect((await browser().post('/reset-password', { token, newPassword })).status).toBe(400);
    expect(await old.session()).toBeNull();
    const again = await browser().post('/sign-in/email', { email: person.email, password });
    expect(again.status).toBe(401);
    expect(await actionsAbout(person.id)).toContain('password.reset');
  });

  it('refuses an expired reset link', async () => {
    const person = await createPerson('member');
    await browser().post('/request-password-reset', { email: person.email });
    await expect.poll(() => lastEmailTo(person.email)).toContain('token=');
    const token = (await lastEmailTo(person.email)).match(/token=(\w+)/)![1]!;
    await db
      .update(schema.verification)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.verification.identifier, storedLink(`reset-password:${token}`)));
    expect((await browser().post('/reset-password', { token, newPassword: password })).status).toBe(
      400,
    );
  });

  it('confirms an email address by link before the first sign-in', async () => {
    const person = await createPerson('applicant');
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, person.id));
    const attempt = await browser().post('/sign-in/email', { email: person.email, password });
    expect(attempt.status).toBe(403);
    await expect.poll(() => lastEmailTo(person.email)).toContain('/verify-email?token=');
  });

  it('changes a password, keeps this session and ends the others', async () => {
    const person = await createPerson('member');
    const here = await signIn(person.email);
    const elsewhere = await signIn(person.email);
    const current = (await here.session())!.session;
    const actor = actorWith(['member'], {
      userId: person.id,
      sessionId: current.id,
      mfaEnabled: false,
    });
    const input = { currentPassword: 'wrong-password', newPassword: 'another-synthetic-password' };
    expect(await changePassword(actor, here.headers(), input)).toBe('wrong');
    expect(
      await changePassword(actor, here.headers(), {
        currentPassword: password,
        newPassword: 'short',
      }),
    ).toBe('weak');
    expect(
      await changePassword(actor, here.headers(), { ...input, currentPassword: password }),
    ).toBe('ok');
    expect(await here.session()).not.toBeNull();
    expect(await elsewhere.session()).toBeNull();
  });

  it('lists and ends only a person’s own sessions', async () => {
    const [mine, theirs] = [await createPerson('member'), await createPerson('member')];
    const here = await signIn(mine.email);
    const other = await signIn(mine.email);
    const victim = await signIn(theirs.email);
    const actor = actorWith(['member'], {
      userId: mine.id,
      sessionId: (await here.session())!.session.id,
    });
    const listed = await listOwnSessions(actor);
    expect(listed.map((row) => row.current).sort()).toEqual([false, true]);
    expect(Object.keys(listed[0]!)).not.toContain('token');

    await endOwnSession(actor, (await victim.session())!.session.id);
    expect(await victim.session()).not.toBeNull();
    await endOtherSessions(actor);
    expect(await other.session()).toBeNull();
    expect(await here.session()).not.toBeNull();
  });

  it('ends a session after 20 minutes without activity, and after 8 hours at most', async () => {
    const person = await createPerson('member');
    const client = await signIn(person.email);
    const [row] = await sessionsOf(person.id);
    const id = row!.id;
    const minutesLeft = async () =>
      ((await sessionsOf(person.id))[0]!.expiresAt.getTime() - Date.now()) / 60_000;
    const set = (values: Partial<typeof session.$inferInsert>) =>
      db.update(session).set(values).where(eq(session.id, id));
    const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000);
    expect(await minutesLeft()).toBeCloseTo(20, 1);

    // Looking at the time, or being read by any page, is not activity.
    await set({ expiresAt: inMinutes(1) });
    await client.session();
    expect(await sessionTime(id, false)).toMatchObject({ canExtend: true });
    expect(await minutesLeft()).toBeCloseTo(1, 1);
    expect((await sessionTime(id, true))!.secondsLeft).toBeGreaterThan(1195);
    expect(await minutesLeft()).toBeCloseTo(20, 1);

    // Activity cannot carry a session past eight hours.
    await set({ createdAt: inMinutes(-8 * 60 + 5) });
    await set({ expiresAt: inMinutes(1) });
    await sessionTime(id, true);
    expect(await minutesLeft()).toBeCloseTo(5, 1);
    await set({ createdAt: inMinutes(-8 * 60 + 1), expiresAt: inMinutes(1) });
    expect(await sessionTime(id, true)).toMatchObject({ canExtend: false });

    // Activity cannot revive one that has ended.
    await set({ expiresAt: inMinutes(-0.01) });
    expect(await sessionTime(id, true)).toBeNull();
    expect(await client.session()).toBeNull();
  });
});

describe('confirming identity', () => {
  it('needs the password and an unused code, and refreshes only this session', async () => {
    const person = await createPerson('president');
    const { client, uri, code } = await enrol(person.email);
    const current = (await client.session())!.session;
    await db.update(session).set({ reauthenticatedAt: null }).where(eq(session.userId, person.id));
    const actor = actorWith(['president'], { userId: person.id, sessionId: current.id });
    const confirm = (input: { password: string; code: string }) =>
      confirmIdentity(actor, client.headers(), input);
    expect(await confirm({ password: 'wrong-password', code: totp(uri, 1) })).toBe('wrong');
    expect(await confirm({ password, code })).toBe('code_used');
    expect((await sessionsOf(person.id))[0]!.reauthenticatedAt).toBeNull();
    expect(await confirm({ password, code: totp(uri, 1) })).toBe('ok');
    expect((await sessionsOf(person.id))[0]!.reauthenticatedAt).not.toBeNull();
    expect(await actionsAbout(person.id)).toContain('identity.confirmed');
  });

  it('replaces backup codes', async () => {
    const person = await createPerson('secretary');
    const { client, backupCodes } = await enrol(person.email);
    const actor = actorWith(['secretary'], { userId: person.id });
    const wrong = await replaceBackupCodes(actor, client.headers(), 'wrong-password');
    expect(wrong).toEqual({ result: 'wrong', codes: [] });
    const { codes } = await replaceBackupCodes(actor, client.headers(), password);
    expect(codes).toHaveLength(10);
    const next = await signIn(person.email);
    const old = await next.post('/two-factor/verify-backup-code', { code: backupCodes[0] });
    expect(old.status).toBe(401);
  });
});

describe('other people’s records', () => {
  const tables = {
    application: schema.application,
    profile: schema.member,
    invoice: schema.invoice,
    receipt: schema.receipt,
    registration: schema.registration,
    certificate: schema.certificate,
  } satisfies Record<RecordKind, object>;

  // Asks about every record in the database for every role, and other test files leave many.
  it(
    'are refused for every role and kind, and the owner is allowed by role',
    { timeout: 30_000 },
    async () => {
      const accounts = await db.select().from(user);
      const idOf = (role: string) =>
        accounts.find((row) => row.email === `${role.replaceAll('_', '-')}@example.test`)!.id;
      const owned = { applicant: 0, member: 0 };
      const mine: Record<string, RecordKind[]> = {
        applicant: ['application', 'invoice'],
        member: ['profile', 'invoice', 'receipt', 'registration', 'certificate'],
      };
      for (const kind of recordKinds) {
        const records = await db.select({ id: tables[kind].id }).from(tables[kind]);
        expect(records.length, kind).toBeGreaterThan(1);
        for (const { id } of records) {
          const allowed: string[] = [];
          for (const role of roles) {
            const actor = actorWith([role], { userId: idOf(role) });
            if ((await decideRecord(db, actor, kind, id)) === 'allowed') allowed.push(role);
          }
          expect(allowed.length, kind).toBeLessThanOrEqual(1);
          for (const role of allowed) {
            expect(mine[role]).toContain(kind);
            owned[role as 'member'] += 1;
          }
          expect(await decideRecord(db, null, kind, id)).toBe('unauthenticated');
        }
      }
      // The sample applicant has one application. The sample member has a profile, an invoice, a receipt,
      // a registration and a certificate.
      expect(owned).toEqual({ applicant: 1, member: 5 });
    },
  );

  it('look the same as missing or malformed ones', async () => {
    const actor = actorWith(['member']);
    for (const id of ['00000000-0000-4000-8000-000000000000', '../1', "' or 1=1", ''])
      expect(await decideRecord(db, actor, 'invoice', id), id).toBe('denied');
  });
});

describe('delegation', () => {
  it('counts only in its period, until revoked, and while the giver holds the permission', async () => {
    const giver = await createPerson('membership_director');
    const helper = await createPerson('board_member');
    const approver = await createPerson('president');
    const hour = 3_600_000;
    const base = {
      fromUserId: giver.id,
      toUserId: helper.id,
      permission: 'membership_workspace:view',
      startsAt: new Date(Date.now() - hour),
      endsAt: new Date(Date.now() + hour),
      reason: 'test',
      approvedBy: approver.id,
    };
    await db.insert(schema.delegation).values([
      { ...base, permission: 'finance_workspace:view' }, // The giver does not hold this one.
      { ...base, permission: 'unknown:view' },
      { ...base, startsAt: new Date(Date.now() + hour / 2) },
      { ...base, startsAt: new Date(Date.now() - 2 * hour), endsAt: new Date(Date.now() - hour) },
    ]);
    expect(await getDelegatedPermissions(db, helper.id)).toEqual([]);
    const [active] = await db.insert(schema.delegation).values(base).returning();
    expect(await getDelegatedPermissions(db, helper.id)).toEqual(['membership_workspace:view']);
    await db
      .update(schema.delegation)
      .set({ revokedAt: new Date(), revokedBy: approver.id })
      .where(eq(schema.delegation.id, active!.id));
    expect(await getDelegatedPermissions(db, helper.id)).toEqual([]);
  });
});

describe('exports', () => {
  const request = {
    name: 'test_list',
    permission: 'audit:view',
    reason: 'Monthly check',
    filter: { status: 'active' },
  } as const;
  const run = (actor = actorWith(['president']), more = {}) =>
    db.transaction((tx) => exportRows(tx, actor, { ...request, ...more }, async () => [1, 2, 3]));

  it('need the permission, a recent confirmation and a reason, and are recorded', async () => {
    for (const role of roles.filter((role) => role !== 'president'))
      await expect(run(actorWith([role])), role).rejects.toThrow('refused');
    await expect(run(actorWith(['president'], { mfaVerified: false }))).rejects.toThrow('refused');
    await expect(run(actorWith(['president'], { confirmedAt: null }))).rejects.toThrow('confirm');
    await expect(run(undefined, { reason: '  ' })).rejects.toThrow('reason');
    expect(await run()).toEqual([1, 2, 3]);
    const events = await db.select().from(auditEvent).where(eq(auditEvent.targetId, 'test_list'));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      reason: 'Monthly check',
      metadata: { status: 'active', rows: 3 },
    });
  });
});

it('never writes personal data or secrets into the audit history', async () => {
  const { rows } = await db.execute<{ text: string }>(
    sql`select coalesce(string_agg(audit_event::text, ' '), '') as text from audit_event`,
  );
  expect(rows[0]!.text.length).toBeGreaterThan(1000);
  expect(rows[0]!.text).not.toMatch(/@|synthetic-password|token|otpauth/i);
  const keys = await db.select({ key: rateLimit.key }).from(rateLimit);
  expect(keys.map((row) => row.key).join()).not.toContain('@');
});

it('refuses staging and production while a test account exists', async () => {
  await expect(assertNoTestIdentities(db, 'production')).rejects.toThrow('test account exists');
  await expect(assertNoTestIdentities(db, 'staging')).rejects.toThrow('test account exists');
  await expect(assertNoTestIdentities(db, 'test')).resolves.toBeUndefined();
});
