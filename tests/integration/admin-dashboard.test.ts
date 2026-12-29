import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccessError, countSignInProblems, getChangeHistory } from '@/modules/governance';
import { countEnquiries, NoticeError } from '@/modules/notifications';
import { recordAudit } from '@/platform/audit/record';
import { getDatabase } from '@/platform/database/client';
import { auditEvent, contactEnquiry } from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { createPerson } from './people';

// Dashboard step A1: what the super admin may read there. Everything is invented.
const db = getDatabase();
const actorFor = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });
const event = (actorId: string | null, action: string, more = {}) =>
  recordAudit(db, { actorId, action, targetType: 'record', targetId: randomUUID(), ...more });

let admin: Actor;
let other: Actor;
beforeAll(async () => {
  admin = await actorFor('it_admin');
  other = await actorFor('finance_director');
});
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

describe('the change history', () => {
  it('holds what this person changed and every change to the website, and nothing else', async () => {
    const secret = `Private reason ${randomUUID()}`;
    for (const action of ['payment.posted', 'application.approved', 'role.granted'])
      await event(other.userId, action, { reason: secret });
    await event(null, 'payment.posted', { reason: secret });
    // Looking, signing in and being refused are not changes, also when it was this person.
    for (const action of [
      'handover.viewed',
      'file.opened',
      'receipt.opened',
      'member.viewed',
      'handover.listed',
      'support_access.read',
      'session.created',
      'sign_in.failed',
      'identity.confirmed',
      'two_step.failed',
      'access.refused',
    ])
      await event(admin.userId, action, { reason: secret });
    await event(admin.userId, 'job.retried', { reason: 'My own reason' });
    await event(admin.userId, 'member_request.opened', { reason: 'I asked for this' });
    await event(other.userId, 'website.page_published', { reason: 'By somebody else' });

    const { rows, actions } = await getChangeHistory(db, admin, {});
    expect(rows.slice(0, 3).map(({ action, reason }) => [action, reason])).toEqual([
      ['website.page_published', 'By somebody else'],
      ['member_request.opened', 'I asked for this'],
      ['job.retried', 'My own reason'],
    ]);
    expect(rows.map(({ reason }) => reason)).not.toContain(secret);
    // Other tests change the website too, and all of that belongs here. Of the rest only this person's own changes do.
    expect(actions).toContain('website.page_published');
    expect(actions.filter((one) => !one.startsWith('website.'))).toEqual([
      'job.retried',
      'member_request.opened',
    ]);
  });

  it('filters by a known change only, turns pages, and gives a few lines for the overview', async () => {
    const person = await actorFor('it_admin');
    for (let index = 0; index < 52; index++)
      await event(person.userId, index % 2 ? 'job.retried' : 'role.removal_reviewed');
    const mine = (action: string) => getChangeHistory(db, person, { action });
    expect((await mine('job.retried')).total).toBe(26);
    const unknown = await mine('payment.posted');
    expect(unknown.action).toBeUndefined();
    const second = await getChangeHistory(db, person, { page: 2 });
    // Other tests leave changes of the website here too, so there can be more than two pages.
    expect(second.rows).toHaveLength(Math.min(50, second.total - 50));
    const page = Math.ceil(second.total / 50);
    const last = await getChangeHistory(db, person, { page });
    expect(last.rows).toHaveLength(last.total - 50 * (page - 1));
    const first = await getChangeHistory(db, person, {});
    expect(first.rows).toHaveLength(50);
    expect(first.rows.map(({ id }) => id)).not.toContain(second.rows[0]!.id);
    expect((await getChangeHistory(db, person, { latest: 5 })).rows).toHaveLength(5);
    expect((await getChangeHistory(db, person, { page: -4 })).page).toBe(1);
  });

  it('records that somebody opened it, but not the lines of the overview', async () => {
    const person = await actorFor('it_admin');
    const views = async () =>
      (
        await db
          .select({ id: auditEvent.id })
          .from(auditEvent)
          .where(
            sql`${auditEvent.actorId} = ${person.userId} and ${auditEvent.action} = 'audit.viewed' and ${auditEvent.targetId} = 'change_history'`,
          )
      ).length;
    await getChangeHistory(db, person, { latest: 5 });
    expect(await views()).toBe(0);
    await getChangeHistory(db, person, {});
    expect(await views()).toBe(1);
  });
});

describe('the numbers of the overview', () => {
  it('counts enquiries by subject for the days asked, erased or not, without a name or a word', async () => {
    const before = await countEnquiries(db, admin, 30);
    const media = (all: typeof before) =>
      all.subjects.find(({ label }) => label === 'Media and press')?.total ?? 0;
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000);
    const words = {
      fullName: 'Ada Example',
      email: 'ada@example.test',
      subject: 'S',
      message: 'M',
    };
    await db.insert(contactEnquiry).values([
      { category: 'media', ...words },
      { category: 'media', erasedAt: new Date(), createdAt: day(29) },
      { category: 'media', erasedAt: new Date(), createdAt: day(31) },
    ]);
    const after = await countEnquiries(db, admin, 30);
    expect(after.total).toBe(before.total + 2);
    expect(media(after)).toBe(media(before) + 2);
    expect(JSON.stringify(after)).not.toMatch(/Ada|example\.test/);
  });

  it('counts sign-in problems of the days asked', async () => {
    const before = await countSignInProblems(db, admin, 7);
    await event(null, 'sign_in.failed');
    await event(other.userId, 'two_step.failed');
    await event(other.userId, 'access.refused');
    await event(other.userId, 'access.refused');
    await db.insert(auditEvent).values({
      action: 'sign_in.failed',
      targetType: 'user',
      targetId: 'unknown',
      occurredAt: new Date(Date.now() - 8 * 86_400_000),
    });
    const after = await countSignInProblems(db, admin, 7);
    // Other test files may sign in at the same time, so there can be more, never fewer.
    expect(after.passwords).toBeGreaterThanOrEqual(before.passwords + 1);
    expect(after.codes).toBeGreaterThanOrEqual(before.codes + 1);
    expect(after.refused).toBeGreaterThanOrEqual(before.refused + 2);
    expect((await countSignInProblems(db, admin, 9)).passwords).toBeGreaterThan(after.passwords);
  });

  it('refuses everybody but the super admin', async () => {
    for (const role of roles.filter((one) => one !== 'it_admin')) {
      const actor = actorWith([role]);
      await expect(getChangeHistory(db, actor, {}), role).rejects.toThrow(AccessError);
      await expect(countEnquiries(db, actor, 30), role).rejects.toThrow(NoticeError);
      await expect(countSignInProblems(db, actor, 7), role).rejects.toThrow(AccessError);
    }
    const unverified = { ...admin, mfaVerified: false };
    await expect(getChangeHistory(db, unverified, {})).rejects.toThrow(AccessError);
    await expect(countEnquiries(db, unverified, 30)).rejects.toThrow(NoticeError);
  });
});
