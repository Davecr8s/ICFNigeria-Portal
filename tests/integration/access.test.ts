import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AccessError,
  decideAccessRequest,
  getAccessOverview,
  getAuditHistory,
  removeRole,
  requestRole,
  requestTwoStepReset,
  reviewRemoval,
  setUpFirstOfficers,
  setUpSuperAdmin,
} from '@/modules/governance';
import { getDatabase } from '@/platform/database/client';
import { account, auditEvent, roleAssignment, user } from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { browser, createPerson, enrol, lastEmailTo, sessionsOf } from './people';

const settings = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
let president: Actor;
let secretary: Actor;
let superAdmin: Actor;

const actorFor = async (...held: Role[]) =>
  actorWith(held, { userId: (await createPerson(...held)).id });
const codeOf = (work: Promise<unknown>) =>
  work.then(
    () => 'ok',
    (error: unknown) => {
      if (error instanceof AccessError) return error.code;
      throw error;
    },
  );
const newEmail = () => `${randomUUID()}@example.test`;
const ask = (actor: Actor, email: string, more = {}) =>
  requestRole(db, actor, {
    name: 'New Example',
    email,
    role: 'finance_director',
    startsOn: '',
    endsOn: '',
    reason: 'Board decision',
    ...more,
  });
const decideOn = (actor: Actor, requestId: string, decision = 'approved') =>
  decideAccessRequest(db, actor, { requestId, decision, reason: 'Checked the minute' });
const openRole = async (userId: string) =>
  (await db.select().from(roleAssignment).where(eq(roleAssignment.userId, userId)))[0]!.id;
const idOf = async (email: string) =>
  (await db.select().from(user).where(eq(user.email, email)))[0]!.id;

beforeAll(async () => {
  president = await actorFor('president');
  secretary = await actorFor('secretary');
  superAdmin = await actorFor('it_admin');
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

describe('giving access', () => {
  it('needs both officers, then invites the person to choose their own password', async () => {
    const email = newEmail();
    const id = await ask(secretary, email.toUpperCase());
    expect(await db.select().from(user).where(eq(user.email, email))).toEqual([]);
    expect(await codeOf(decideOn(secretary, id))).toBe('needs_other_officer');
    await decideOn(president, id);

    const userId = await idOf(email);
    expect(await getActiveRoles(db, userId)).toEqual(['finance_director']);
    expect(await db.select().from(account).where(eq(account.userId, userId))).toEqual([]);
    const token = (await lastEmailTo(email)).match(/token=(\w+)/)![1]!;
    const newPassword = 'chosen-by-the-person';
    expect((await browser().post('/reset-password', { token, newPassword })).status).toBe(200);
    const signedIn = await browser().post('/sign-in/email', { email, password: newPassword });
    expect(signedIn.status).toBe(200);

    const events = await db.select().from(auditEvent).where(eq(auditEvent.targetId, userId));
    expect(events.find((event) => event.action === 'role.granted')).toMatchObject({
      actorId: president.userId,
      reason: 'Checked the minute',
      metadata: { role: 'finance_director' },
    });
  });

  it('is refused to every role except the two officers', async () => {
    const id = await ask(secretary, newEmail());
    const target = await openRole((await createPerson('board_member')).id);
    for (const role of roles) {
      if (role === 'president' || role === 'secretary') continue;
      const actor = actorWith([role]);
      expect(await codeOf(ask(actor, newEmail())), role).toBe('not_allowed');
      expect(await codeOf(decideOn(actor, id)), role).toBe('not_allowed');
      expect(
        await codeOf(removeRole(db, actor, { assignmentId: target, reason: 'not allowed' })),
      ).toBe('not_allowed');
      if (role !== 'it_admin')
        expect(await codeOf(getAccessOverview(db, actor)), role).toBe('not_allowed');
    }
  });

  it('needs two-step verification and a recent confirmation', async () => {
    const id = await ask(secretary, newEmail());
    expect(await codeOf(decideOn({ ...president, mfaVerified: false }, id))).toBe('not_allowed');
    const stale = { ...president, confirmedAt: new Date(Date.now() - 11 * 60_000) };
    expect(await codeOf(decideOn(stale, id))).toBe('confirmation_needed');
    expect(await codeOf(ask(stale, newEmail()))).toBe('confirmation_needed');
  });

  it('refuses your own access, repeated requests and unsafe input', async () => {
    const [self] = await db.select().from(user).where(eq(user.id, president.userId));
    expect(await codeOf(ask(president, self!.email))).toBe('own_access');
    const forPresident = await ask(secretary, self!.email);
    expect(await codeOf(decideOn(president, forPresident))).toBe('own_access');
    await decideOn(superAdmin, forPresident, 'returned');

    const email = newEmail();
    await ask(secretary, email);
    expect(await codeOf(ask(president, email))).toBe('already_requested');
    const holder = await createPerson('finance_director');
    expect(await codeOf(ask(secretary, holder.email))).toBe('already_held');

    for (const more of [
      { role: 'member' },
      { role: 'root' },
      { reason: ' ' },
      { email: 'nope' },
      { startsOn: '2030-02-01', endsOn: '2030-01-01' },
      { endsOn: '2020-01-01' },
    ])
      expect(await codeOf(ask(secretary, newEmail(), more)), JSON.stringify(more)).toBe(
        'invalid_input',
      );
  });

  it('gives nothing when returned, and cannot be decided again', async () => {
    const email = newEmail();
    const id = await ask(secretary, email);
    await decideOn(president, id, 'returned');
    expect(await db.select().from(user).where(eq(user.email, email))).toEqual([]);
    expect(await codeOf(decideOn(president, id))).toBe('not_open');
    expect(await codeOf(ask(secretary, email))).toBe('ok');
  });

  it('respects the start and end dates', async () => {
    const email = newEmail();
    await decideOn(
      president,
      await ask(secretary, email, { startsOn: '2090-01-01', endsOn: '2090-01-31' }),
    );
    const userId = await idOf(email);
    expect(await getActiveRoles(db, userId)).toEqual([]);
    const [row] = await db.select().from(roleAssignment).where(eq(roleAssignment.userId, userId));
    expect(row!.startsAt.toISOString()).toBe('2089-12-31T23:00:00.000Z');
    expect(row!.endsAt!.toISOString()).toBe('2090-01-31T23:00:00.000Z');
  });

  it('gives the role once when the approval is sent several times at once', async () => {
    const email = newEmail();
    const id = await ask(secretary, email);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => codeOf(decideOn(president, id))),
    );
    expect(results.sort()).toEqual(['not_open', 'not_open', 'not_open', 'not_open', 'ok']);
    expect(await getActiveRoles(db, await idOf(email))).toEqual(['finance_director']);
  });

  it('stops an officer whose own access ended while the request waited', async () => {
    const leaving = await actorFor('secretary');
    const email = newEmail();
    const id = await ask(leaving, email);
    await removeRole(db, president, {
      assignmentId: await openRole(leaving.userId),
      reason: 'Left the office',
    });
    expect(await codeOf(decideOn(president, id))).toBe('requester_left');
    expect(await codeOf(ask(leaving, newEmail()))).toBe('not_allowed');
  });
});

describe('removing access', () => {
  it('works at once, ends every session, and is reviewed by the other officer', async () => {
    const person = await createPerson('finance_director');
    const { client } = await enrol(person.email);
    expect(await client.session()).not.toBeNull();
    const input = { assignmentId: await openRole(person.id), reason: 'Left the team' };
    await removeRole(db, secretary, input);
    expect(await client.session()).toBeNull();
    expect(await sessionsOf(person.id)).toEqual([]);
    expect(await getActiveRoles(db, person.id)).toEqual([]);
    expect(await codeOf(removeRole(db, president, input))).toBe('not_open');

    const [event] = await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.targetId, person.id), eq(auditEvent.action, 'role.revoked')))
      .orderBy(desc(auditEvent.id));
    expect(event).toMatchObject({
      actorId: secretary.userId,
      reason: 'Left the team',
      metadata: { role: 'finance_director', sessions: 1 },
    });

    const { removals } = await getAccessOverview(db, president);
    expect(removals.map((row) => row.assignmentId)).toContain(input.assignmentId);
    expect(await codeOf(reviewRemoval(db, secretary, input))).toBe('needs_other_officer');
    await reviewRemoval(db, president, input);
    expect(await codeOf(reviewRemoval(db, president, input))).toBe('not_open');
  });

  it('cannot be used on yourself, without a reason, or on a member', async () => {
    const own = await openRole(president.userId);
    expect(
      await codeOf(removeRole(db, president, { assignmentId: own, reason: 'resigning' })),
    ).toBe('own_access');
    const other = await openRole((await createPerson('board_member')).id);
    expect(await codeOf(removeRole(db, president, { assignmentId: other, reason: '' }))).toBe(
      'invalid_input',
    );
    const member = await openRole((await createPerson('member')).id);
    expect(
      await codeOf(removeRole(db, president, { assignmentId: member, reason: 'wrong page' })),
    ).toBe('not_open');
  });

  it('lets only one of two officers remove each other at the same moment', async () => {
    const [first, second] = [await actorFor('president'), await actorFor('secretary')];
    const remove = async (by: Actor, target: Actor) =>
      codeOf(
        removeRole(db, by, { assignmentId: await openRole(target.userId), reason: 'Conflict' }),
      );
    const results = await Promise.all([remove(first, second), remove(second, first)]);
    expect(results.sort()).toEqual(['not_allowed', 'ok']);
  });
});

describe('the super admin', () => {
  it('approves a new President or Secretary that an officer asked for, and nobody else can', async () => {
    const another = await actorFor('president');
    for (const [role, by] of [
      ['president', secretary],
      ['secretary', president],
    ] as const) {
      const email = newEmail();
      const id = await ask(by, email, { role });
      for (const officer of [another, secretary, president])
        if (officer !== by) expect(await codeOf(decideOn(officer, id))).toBe('needs_super_admin');
      const seen = (await getAccessOverview(db, superAdmin)).requests.find((row) => row.id === id);
      expect(seen).toMatchObject({ aboutOfficer: true, canDecide: true });
      await decideOn(superAdmin, id);
      expect(await getActiveRoles(db, await idOf(email))).toEqual([role]);
    }
  });

  it('approves a reset for an officer who lost phone and codes', async () => {
    const person = await createPerson('president');
    const { client } = await enrol(person.email);
    const id = await requestTwoStepReset(db, secretary, {
      userId: person.id,
      reason: 'Lost phone and codes',
    });
    expect(await codeOf(decideOn(president, id))).toBe('needs_super_admin');
    await decideOn(superAdmin, id);
    expect(await client.session()).toBeNull();
    expect(await lastEmailTo(person.email)).toContain('/reset-password?token=');
  });

  it('cannot start, remove or approve anything else, or act alone', async () => {
    const id = await ask(secretary, newEmail());
    expect(await codeOf(decideOn(superAdmin, id))).toBe('needs_other_officer');
    expect(await codeOf(ask(superAdmin, newEmail(), { role: 'president' }))).toBe('not_allowed');
    const target = await openRole((await createPerson('board_member')).id);
    const input = { assignmentId: target, reason: 'not allowed' };
    expect(await codeOf(removeRole(db, superAdmin, input))).toBe('not_allowed');
    await removeRole(db, secretary, input);
    expect(await codeOf(reviewRemoval(db, superAdmin, input))).toBe('needs_other_officer');

    const both = await actorFor('secretary', 'it_admin');
    const own = await ask(both, newEmail(), { role: 'president' });
    expect(await codeOf(decideOn(both, own))).toBe('needs_other_officer');
    const [self] = await db.select().from(user).where(eq(user.id, superAdmin.userId));
    const promotion = await ask(secretary, self!.email, { role: 'president' });
    expect(await codeOf(decideOn(superAdmin, promotion))).toBe('own_access');
  });

  it('sees only what concerns the officers, needs two-step verification, and loses the power at once', async () => {
    const ordinary = await ask(secretary, newEmail());
    const view = await getAccessOverview(db, superAdmin);
    expect(view.canChange).toBe(false);
    expect(view.requests.map((row) => row.id)).not.toContain(ordinary);
    expect([...view.requests, ...view.removals].every((row) => row.aboutOfficer)).toBe(true);

    const id = await ask(secretary, newEmail(), { role: 'president' });
    expect(await codeOf(decideOn({ ...superAdmin, mfaVerified: false }, id))).toBe('not_allowed');
    expect(await codeOf(decideOn({ ...superAdmin, confirmedAt: null }, id))).toBe(
      'confirmation_needed',
    );
    const leaving = await actorFor('it_admin');
    await removeRole(db, secretary, {
      assignmentId: await openRole(leaving.userId),
      reason: 'Left the team',
    });
    expect(await codeOf(decideOn(leaving, id))).toBe('not_allowed');
  });

  it('reviews the removal of an officer', async () => {
    const officer = await createPerson('president');
    const input = { assignmentId: await openRole(officer.id), reason: 'Term ended' };
    await removeRole(db, secretary, input);
    expect(await codeOf(reviewRemoval(db, president, input))).toBe('needs_super_admin');
    await reviewRemoval(db, superAdmin, input);
    expect(await codeOf(reviewRemoval(db, superAdmin, input))).toBe('not_open');
  });
});

it('resets lost two-step verification only when both officers agree', async () => {
  const person = await createPerson('education_director');
  const input = { userId: person.id, reason: 'Lost phone, called back' };
  expect(await codeOf(requestTwoStepReset(db, secretary, input))).toBe('no_two_step');
  const { client } = await enrol(person.email);
  const id = await requestTwoStepReset(db, secretary, input);
  expect(await client.session()).not.toBeNull();
  await decideOn(president, id);

  expect(await client.session()).toBeNull();
  const [after] = await db.select().from(user).where(eq(user.id, person.id));
  expect(after!.twoFactorEnabled).toBe(false);
  // The old password alone must not be enough to set up a new phone.
  expect(await db.select().from(account).where(eq(account.userId, person.id))).toEqual([]);
  expect(await lastEmailTo(person.email)).toContain('/reset-password?token=');
  expect(await getActiveRoles(db, person.id)).toEqual(['education_director']);
});

describe('audit history', () => {
  it('shows everything to the President, technical events to IT, and nothing to others', async () => {
    const everything = await getAuditHistory(db, president, {});
    expect(everything.actions).toContain('role.granted');
    const technical = await getAuditHistory(db, await actorFor('it_admin'), {});
    expect(technical.actions).toContain('session.created');
    expect(
      technical.actions.filter((action) => /^(role|access_request|audit|export)\./.test(action)),
    ).toEqual([]);
    expect(technical.rows.every((row) => technical.actions.includes(row.action))).toBe(true);
    const hidden = await getAuditHistory(db, actorWith(['it_admin']), { action: 'role.granted' });
    expect(hidden.action).toBeUndefined();
    for (const role of roles) {
      if (role === 'president' || role === 'it_admin') continue;
      expect(await codeOf(getAuditHistory(db, actorWith([role]), {})), role).toBe('not_allowed');
    }
  });

  it('records that it was viewed', async () => {
    const viewer = await actorFor('president');
    await getAuditHistory(db, viewer, { action: 'made up by the visitor', page: -5 });
    const events = await db.select().from(auditEvent).where(eq(auditEvent.actorId, viewer.userId));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'audit.viewed',
      metadata: { action: 'all', page: 1 },
    });
  });
});

it('sets up the first officers once, without any password', async () => {
  for (const office of ['president', 'secretary'] as const) {
    const email = `first-${office}@example.test`;
    const userId = await idOf(email);
    expect(await getActiveRoles(db, userId)).toEqual([office]);
    expect(await db.select().from(account).where(eq(account.userId, userId))).toEqual([]);
    // Tests that ran before may have asked this President to approve something.
    expect(await lastEmailTo(email, 'access.invited')).toContain('/reset-password?token=');
  }
  const input = {
    president: { name: 'First Example', email: newEmail() },
    secretary: { name: 'Second Example', email: newEmail() },
    approval: 'Minute 1',
  };
  expect(await codeOf(setUpFirstOfficers(db, input))).toBe('already_held');
  const same = { ...input, secretary: input.president };
  expect(await codeOf(setUpFirstOfficers(db, same))).toBe('invalid_input');
});

describe('the command that sets up the super admin', () => {
  const password = 'an invented password';
  const enter = async (email: string, words: string) =>
    (await browser().post('/sign-in/email', { email, password: words })).status;

  it('creates the account, with a role, a hidden password and a line in the history', async () => {
    const email = newEmail();
    const input = { name: 'Admin Example', email: `  ${email.toUpperCase()} `, password };
    expect(await setUpSuperAdmin(db, input)).toBe('created');
    const userId = await idOf(email);
    expect(await getActiveRoles(db, userId)).toEqual(['it_admin']);
    const [own] = await db.select().from(account).where(eq(account.userId, userId));
    expect(own!.password).not.toContain(password);
    const history = await db.select().from(auditEvent).where(eq(auditEvent.targetId, userId));
    expect(history.map(({ action }) => action).sort()).toEqual(['password.reset', 'role.granted']);
    const words = JSON.stringify(history.map((one) => ({ ...one, id: null })));
    expect(words).not.toContain(password);
    expect(words).not.toContain(email);
    // Signs in for real, and only with this password.
    expect(await enter(email, 'another invented one')).toBe(401);
    expect(await enter(email, password)).toBe(200);
  });

  it('replaces the password when it runs again, and signs out every browser', async () => {
    const email = newEmail();
    const input = { name: 'Admin Example', email, password };
    await setUpSuperAdmin(db, input);
    const userId = await idOf(email);
    await enter(email, password);
    expect(await sessionsOf(userId)).toHaveLength(1);
    const next = 'a second invented password';
    expect(await setUpSuperAdmin(db, { ...input, password: next })).toBe('changed');
    expect(await sessionsOf(userId)).toHaveLength(0);
    expect(await getActiveRoles(db, userId)).toEqual(['it_admin']);
    expect(await enter(email, password)).toBe(401);
    expect(await enter(email, next)).toBe(200);
  });

  it('refuses a short password, a wrong address and every server', async () => {
    const input = { name: 'Admin Example', email: newEmail(), password };
    expect(await codeOf(setUpSuperAdmin(db, { ...input, password: 'elevenchars' }))).toBe(
      'invalid_input',
    );
    expect(await codeOf(setUpSuperAdmin(db, { ...input, email: 'admin' }))).toBe('invalid_input');
    for (const place of ['staging', 'production'] as const) {
      settings.current = { APP_ENV: place };
      const answer = await codeOf(setUpSuperAdmin(db, input));
      settings.current = {};
      expect(answer).toBe('not_allowed');
    }
    expect(await db.select().from(user).where(eq(user.email, input.email))).toEqual([]);
  });
});
