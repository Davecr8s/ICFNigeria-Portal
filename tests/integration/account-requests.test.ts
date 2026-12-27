import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answerInvite,
  closeAccountRequest,
  confirmAccountRequest,
  getAccountRequest,
  getOwnInvite,
  inviteMember,
  listAccountRequests,
  requestAccount,
} from '@/modules/identity';
import type { Env } from '@/platform/config/env';
import { createActivationToken, createGuestToken } from '@/platform/auth/links';
import { getDatabase } from '@/platform/database/client';
import {
  account,
  activationRequest,
  auditEvent,
  chapterStatusChange,
  invoice,
  member,
  membershipTerm,
  notification,
  user,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { browser, createPerson, lastEmailTo } from './people';

const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});
const { POST } = await import('@/app/api/activate/route');

const db = getDatabase();
const origin = process.env.APP_URL!;
let director: Actor;
let support: Actor;
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
beforeEach(async () => {
  settings.current = { INVITATIONS_MODE: 'open' };
  [director, support] = await Promise.all([as('membership_director'), as('membership_support')]);
});
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

const tag = () => randomUUID().slice(0, 8).toUpperCase();
const reason = 'A good reason';
const refused = (code: string) => expect.objectContaining({ code });
const newEmail = () => `${randomUUID()}@example.test`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function record(more: { userId?: string; contactEmail?: string } = {}) {
  const [row] = await db
    .insert(member)
    .values({ fullName: `Person ${tag()} Example`, chapterId: `T-${tag()}`, ...more })
    .returning();
  const memberId = row!.id;
  await db.insert(chapterStatusChange).values({ memberId, toStatus: 'active', reason });
  await db
    .insert(membershipTerm)
    .values({ memberId, tierCode: 'T', startsOn: day(-30), endsOn: day(300) });
  return row!;
}
const ask = (
  email: string,
  more: { name?: unknown; chapterId?: unknown; globalId?: unknown } = {},
) =>
  requestAccount(db, {
    name: 'Ada Example',
    chapterId: '',
    globalId: '',
    network: randomUUID(),
    ...more,
    email,
  });
const personOf = async (email: string) =>
  (await db.select().from(user).where(eq(user.email, email)))[0];
const requestsOf = (userId: string) =>
  db.select().from(activationRequest).where(eq(activationRequest.userId, userId));
const kindsTo = async (id: string) =>
  (await db.select().from(notification).where(eq(notification.recipientUserId, id))).map(
    ({ kind }) => kind,
  );
const listed = async (actor: Actor, q: string, status = '') =>
  (await listAccountRequests(db, actor, { q, status, page: 1 })).rows;
/** Asks and confirms with the link from the email, as the owner of the mailbox does. */
async function confirmed(email: string, more: Parameters<typeof ask>[1] = {}) {
  expect(await ask(email, more)).toBe('sent');
  const token = (await lastEmailTo(email, 'activation.confirm')).match(/token=([\w.-]+)/)![1];
  expect(await confirmAccountRequest(db, token)).toBe(true);
  const { id: userId } = (await personOf(email))!;
  return { userId, id: (await requestsOf(userId)).find((row) => !row.outcome)!.id, token };
}

describe('asking for an account as an existing member', () => {
  it('says the same whatever is true, and tells only the owner of the address', async () => {
    const row = await record({ contactEmail: newEmail() });
    const owner = await createPerson('member');
    await record({ userId: owner.id });
    const send = async (email: string, chapterId = '') => {
      const body = JSON.stringify({ name: 'Ada Example', email, chapterId, globalId: '' });
      const answer = await POST(
        new Request(`${origin}/api/activate`, {
          method: 'POST',
          body,
          headers: { origin, 'content-length': String(body.length) },
        }),
      );
      return [answer.status, await answer.text(), answer.headers.get('cache-control')];
    };
    const unknown = await send(newEmail(), `T-${tag()}`);
    expect(unknown).toEqual([200, '{"result":"sent"}', 'no-store']);
    expect(await send(row.contactEmail!, row.chapterId!)).toEqual(unknown);
    expect(await send(owner.email)).toEqual(unknown);
    expect(await kindsTo(owner.id)).toEqual(['activation.account_exists']);
    expect(await requestsOf(owner.id)).toEqual([]);
    // Nothing in the email says that a record exists either.
    const words = await lastEmailTo(row.contactEmail!);
    expect(words).not.toMatch(new RegExp(`${row.chapterId}|${row.fullName}`));
  });

  it('is seen by Membership only after the address is confirmed', async () => {
    const email = newEmail();
    await ask(email, { chapterId: 'T-1', globalId: 'G-1' });
    const { id: userId } = (await personOf(email))!;
    expect(await listed(director, email)).toEqual([]);
    expect(await getActiveRoles(db, userId)).toEqual([]);
    const [open] = await requestsOf(userId);
    // Neither an identifier alone nor a link made for something else will do.
    for (const token of [open!.id, `${open!.id}.x`, createGuestToken(open!.id), null, {}])
      expect(await confirmAccountRequest(db, token), String(token)).toBe(false);
    expect(await getAccountRequest(db, director, open!.id)).toBeNull();

    const token = createActivationToken(open!.id);
    expect(await confirmAccountRequest(db, token)).toBe(true);
    expect(await confirmAccountRequest(db, token)).toBe(true);
    expect(await listed(director, email)).toMatchObject([{ id: open!.id, status: 'Waiting' }]);
    for (const actor of [director, support])
      expect((await kindsTo(actor.userId)).filter((k) => k === 'activation.waiting')).toHaveLength(
        1,
      );
    expect((await kindsTo(userId)).filter((k) => k === 'activation.received')).toHaveLength(1);
    // Asking again changes nothing that was confirmed.
    await ask(email, { name: 'Another Name', chapterId: 'T-2' });
    expect(await requestsOf(userId)).toMatchObject([{ claimedChapterId: 'T-1', outcome: null }]);
  });

  it('works for one day, and a newer request replaces one that was not confirmed', async () => {
    const email = newEmail();
    await ask(email);
    const { id: userId } = (await personOf(email))!;
    const [first] = await requestsOf(userId);
    await ask(email, { chapterId: 'T-9' });
    expect(await confirmAccountRequest(db, createActivationToken(first!.id))).toBe(false);
    const [late] = await db
      .insert(activationRequest)
      .values({
        userId: (await createPerson()).id,
        fullName: 'Ada Example',
        createdAt: new Date(Date.now() - 25 * 3_600_000),
      })
      .returning();
    expect(await confirmAccountRequest(db, createActivationToken(late!.id))).toBe(false);
  });

  it('checks what was typed, is limited, and is closed while invitations are closed', async () => {
    const email = newEmail();
    expect(await ask(email, { name: '123' })).toBe('invalid_name');
    expect(await ask('not an address')).toBe('invalid_email');
    expect(await ask(email, { chapterId: 'x'.repeat(41) })).toBe('invalid_id');
    const network = randomUUID();
    const from = (to: string) =>
      requestAccount(db, { name: 'Ada', email: to, chapterId: '', globalId: '', network });
    const answers = [];
    for (let count = 0; count < 11; count += 1) answers.push(await from(newEmail()));
    expect([answers.slice(0, 10), answers[10]]).toEqual([Array(10).fill('sent'), 'too_many']);
    settings.current = { INVITATIONS_MODE: 'closed' };
    expect(await ask(email)).toBe('closed');
    expect(await personOf(email)).toBeUndefined();
  });
});

describe('answering a request', () => {
  it('is open to nobody outside Membership, and closing it only to the Director', async () => {
    const { id } = await confirmed(newEmail());
    for (const role of roles) {
      const actor = await as(role);
      const reads = role === 'membership_director' || role === 'membership_support';
      if (reads) expect(await getAccountRequest(db, actor, id), role).toMatchObject({ id });
      else {
        await expect(getAccountRequest(db, actor, id), role).rejects.toEqual(
          refused('not_allowed'),
        );
        await expect(listed(actor, ''), role).rejects.toEqual(refused('not_allowed'));
      }
      if (role !== 'membership_director')
        await expect(closeAccountRequest(db, actor, { request: id, reason }), role).rejects.toEqual(
          refused('not_allowed'),
        );
    }
    await expect(closeAccountRequest(db, director, { request: id, reason: '' })).rejects.toEqual(
      refused('invalid_input'),
    );
    await closeAccountRequest(db, director, { request: id, reason });
    await expect(closeAccountRequest(db, director, { request: id, reason })).rejects.toEqual(
      refused('not_open'),
    );
    expect(await getAccountRequest(db, support, id)).toMatchObject({ status: 'Closed', reason });
    const entries = await db
      .select({ action: auditEvent.action })
      .from(auditEvent)
      .where(and(eq(auditEvent.targetId, id), eq(auditEvent.targetType, 'activation_request')))
      .orderBy(auditEvent.id);
    expect(entries.map(({ action }) => action)).toEqual([
      'activation.confirmed',
      'activation.closed',
    ]);
  });

  it('hides the Director’s own request from the Director', async () => {
    const own = await createPerson('membership_director');
    const actor = actorWith(['membership_director'], { userId: own.id });
    const { id } = await confirmed(own.email);
    expect(await listed(actor, own.email)).toEqual([]);
    expect(await getAccountRequest(db, actor, id)).toBeNull();
    await expect(closeAccountRequest(db, actor, { request: id, reason })).rejects.toEqual(
      refused('own_request'),
    );
    expect(await kindsTo(own.id)).not.toContain('activation.waiting');
  });

  it('shows the records that share a detail, and joins nothing by itself', async () => {
    const email = newEmail();
    const row = await record({ contactEmail: email });
    const other = await record();
    const { id, userId } = await confirmed(email, {
      name: row.fullName,
      chapterId: other.chapterId!.toLowerCase(),
    });
    const found = (await getAccountRequest(db, director, id))!;
    expect(found.hasPassword).toBe(false);
    expect(new Map(found.records.map((one) => [one.id, one.reasons]))).toEqual(
      new Map(
        [
          [row.id, ['email', 'name'].sort()],
          [other.id, ['chapter_id']],
        ].map(([key, value]) => [key, expect.arrayContaining(value as string[])] as const),
      ),
    );
    for (const one of [row, other])
      expect((await db.select().from(member).where(eq(member.id, one.id)))[0]!.userId).toBeNull();
    expect(await getActiveRoles(db, userId)).toEqual([]);
  });

  it('ends in an invitation that changes neither the membership nor what is owed', async () => {
    const row = await record();
    const email = newEmail();
    const { id, userId } = await confirmed(email, { name: 'Typed Name', chapterId: row.chapterId });
    const before = await db.$count(invoice);
    const terms = await db.$count(membershipTerm, eq(membershipTerm.memberId, row.id));
    await inviteMember(db, director, { member: row.id, email, reason });
    expect(await getAccountRequest(db, support, id)).toMatchObject({ status: 'Invited' });
    // The record's name, not what was typed on a public page.
    expect((await personOf(email))!.name).toBe(row.fullName);

    const token = (await lastEmailTo(email, 'member.invited')).match(/token=([\w-]+)&for=activate/);
    const answer = await browser().post('/reset-password', {
      token: token![1],
      newPassword: 'a-new-synthetic-one',
    });
    expect(answer.status).toBe(200);
    const self = actorWith([], { userId });
    const offer = (await getOwnInvite(db, self))!;
    await answerInvite(db, self, { invite: offer.id, answer: 'accepted' });
    const [after] = await db.select().from(member).where(eq(member.id, row.id));
    expect(after).toMatchObject({ userId, chapterStatus: 'active', chapterId: row.chapterId });
    expect(await db.$count(membershipTerm, eq(membershipTerm.memberId, row.id))).toBe(terms);
    expect(await db.$count(invoice)).toBe(before);
    // Later, the same address is only told to sign in.
    await ask(email);
    expect(await kindsTo(userId)).toContain('activation.account_exists');
  });

  it('never lets an unconfirmed request, or an account in use, skip the second person', async () => {
    const row = await record();
    const email = newEmail();
    await ask(email);
    await expect(inviteMember(db, director, { member: row.id, email, reason })).rejects.toEqual(
      refused('email_in_use'),
    );
    const known = await createPerson('applicant');
    const { id } = await confirmed(known.email);
    expect(await getAccountRequest(db, director, id)).toMatchObject({ hasPassword: true });
    await expect(
      inviteMember(db, director, { member: row.id, email: known.email, reason }),
    ).rejects.toEqual(refused('email_in_use'));
    expect(await db.$count(account, eq(account.userId, known.id))).toBe(1);
  });

  it('is kept by the database: nothing starts confirmed, changes back or disappears', async () => {
    const { id, userId } = await confirmed(newEmail());
    const mine = eq(activationRequest.id, id);
    const change = (values: object) => db.update(activationRequest).set(values).where(mine);
    await expect(change({ fullName: 'Another' })).rejects.toThrow();
    await expect(change({ confirmedAt: null })).rejects.toThrow();
    await expect(change({ outcome: 'replaced', settledAt: new Date() })).rejects.toThrow();
    await expect(
      change({ outcome: 'closed', reason, settledBy: userId, settledAt: new Date() }),
    ).rejects.toThrow();
    await expect(db.delete(activationRequest).where(mine)).rejects.toThrow();
    await expect(
      db.insert(activationRequest).values({
        userId: (await createPerson()).id,
        fullName: 'Ada',
        confirmedAt: new Date(),
      }),
    ).rejects.toThrow();
    expect(await requestsOf(userId)).toHaveLength(1);
  });
});
