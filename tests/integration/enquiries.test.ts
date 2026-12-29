import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  askContact,
  countEnquiries,
  countWaitingEnquiries,
  eraseEmailedEnquiries,
  getEnquiry,
  listEnquiries,
  settleEnquiry,
} from '@/modules/notifications';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { auditEvent, contactEnquiry, notification } from '@/platform/database/schema';
import type { EmailMessage } from '@/platform/email/email';
import { stopSender } from '@/platform/jobs/client';
import { createDelivery } from '@/platform/messages/deliver';
import type { Actor } from '@/platform/permissions/policy';
import { roles } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { createPerson } from './people';

const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

// Dashboard step A5.1: the enquiries of the Contact page. Everything is invented.
const db = getDatabase();
const open: Partial<Env> = {
  CONTACT_EMAIL: 'contact@example.test',
  EMAIL_MODE: 'capture',
  ENQUIRIES_MODE: 'open',
};
const refused = (code: string) => expect.objectContaining({ code });
let admin: Actor;
let second: Actor;
beforeAll(async () => {
  admin = actorWith(['it_admin'], { userId: (await createPerson('it_admin')).id });
  second = actorWith(['it_admin'], { userId: (await createPerson('it_admin')).id });
});
beforeEach(() => void (settings.current = { ...open }));
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

async function asked(more: object = {}) {
  const mark = randomUUID();
  const input = {
    name: 'Ada Example',
    email: `${mark}@example.test`,
    phone: '+234 000 000 0000',
    category: 'partnership',
    subject: `Subject ${mark}`,
    message: `First line ${mark}\nSecond line`,
    ...more,
  };
  expect(await askContact(db, input, randomUUID())).toMatchObject({ result: 'queued' });
  const [row] = await db.select().from(contactEnquiry).where(eq(contactEnquiry.email, input.email));
  const [message] = await db.select().from(notification).where(eq(notification.targetId, row!.id));
  return { input, mark, id: row!.id, message: message!.id };
}
const rowOf = async (id: string) =>
  (await db.select().from(contactEnquiry).where(eq(contactEnquiry.id, id)))[0]!;
const settle = (id: string, ending = 'answered', actor = admin) =>
  settleEnquiry(db, actor, { enquiry: id, ending });
const list = (q: string, status = '', page = 1) => listEnquiries(db, admin, { q, status, page });
const events = async (id: string) =>
  (await db.select().from(auditEvent).where(eq(auditEvent.targetId, id)))
    .filter(({ action }) => action !== 'contact.asked')
    .map(({ action, actorId }) => [action, actorId]);
async function deliver(message: string) {
  const sent: EmailMessage[] = [];
  await createDelivery(db, { send: async (one) => void sent.push(one) })({
    notificationId: message,
  });
  return sent;
}
const empty = { fullName: null, email: null, phone: null, subject: null, message: null };
/** One that came some days ago. */
const old = async (days: number, more: object = {}) =>
  (
    await db
      .insert(contactEnquiry)
      .values({
        ...{ category: 'media' as const, fullName: 'Ada Example', email: 'ada@example.test' },
        ...{ subject: 'Old', message: 'M', createdAt: new Date(Date.now() - days * 86_400_000) },
        ...more,
      })
      .returning()
  )[0]!.id;

describe('who reads enquiries', () => {
  it('is the super admin only, with two-step verification, for every query and command', async () => {
    const { id } = await asked();
    const calls: [string, (actor: Actor) => Promise<unknown>][] = [
      ['list', (actor) => listEnquiries(db, actor, { q: '', status: '', page: 1 })],
      ['read', (actor) => getEnquiry(db, actor, id)],
      ['settle', (actor) => settle(id, 'answered', actor)],
      ['count', (actor) => countWaitingEnquiries(db, actor)],
    ];
    const others = roles.filter((role) => role !== 'it_admin').map((role) => actorWith([role]));
    for (const actor of [...others, { ...admin, mfaVerified: false }])
      for (const [name, call] of calls)
        await expect(call(actor), `${actor.roles[0]} ${name}`).rejects.toEqual(
          refused('not_allowed'),
        );
    expect(await events(id)).toEqual([]);
    expect((await rowOf(id)).erasedAt).toBeNull();
  });

  it('is nobody while the list is closed', async () => {
    const { id } = await asked();
    settings.current = { ...open, ENQUIRIES_MODE: 'closed' };
    await expect(list('')).rejects.toEqual(refused('closed'));
    await expect(getEnquiry(db, admin, id)).rejects.toEqual(refused('closed'));
    await expect(settle(id)).rejects.toEqual(refused('closed'));
    expect(await countWaitingEnquiries(db, admin)).toBeNull();
    expect((await rowOf(id)).erasedAt).toBeNull();
  });
});

describe('an enquiry', () => {
  it('is still there after its email has gone, and the mailbox gets it as before', async () => {
    const { id, input, message } = await asked();
    expect((await getEnquiry(db, admin, id))!.emailed).toBe(false);
    const sent = await deliver(message);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe('contact@example.test');
    expect(sent[0]!.text).toContain('Second line');
    expect(await getEnquiry(db, admin, id)).toMatchObject({
      state: 'waiting',
      emailed: true,
      topic: 'Partnership and sponsorship',
      words: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        subject: input.subject,
        message: input.message,
      },
    });
    // Not a second time.
    expect(await deliver(message)).toEqual([]);
  });

  it('is found by name, address, subject and reference, and the list shows no message or number', async () => {
    const { id, input, mark } = await asked({
      name: `Bola ${randomUUID().replaceAll(/\d|-/g, 'a')}`,
    });
    const reference = (await getEnquiry(db, admin, id))!.reference;
    for (const text of [input.name, input.email, `subject ${mark}`, reference.toLowerCase()])
      expect(
        (await list(text)).rows.map((row) => row.id),
        text,
      ).toEqual([id]);
    expect((await list(`First line ${mark}`)).total).toBe(0);
    // Signs that mean "anything" to the database are ordinary letters here.
    for (const wild of [`_${mark.slice(1)}`, `${mark.slice(0, 20)}%${mark.slice(21)}`])
      expect((await list(wild)).total, wild).toBe(0);
    expect(JSON.stringify(await list(mark))).not.toMatch(/First line|\+234/);
    expect((await list(mark, 'About: Partnership and sponsorship')).total).toBe(1);
    expect((await list(mark, 'About: Media and press')).total).toBe(0);
    expect((await list(mark, 'Waiting')).total).toBe(1);
    expect((await list(mark, 'Answered')).total).toBe(0);
  });

  it('is recorded each time it is opened, not for the list', async () => {
    const { id, mark } = await asked();
    await list(mark);
    expect(await events(id)).toEqual([]);
    await getEnquiry(db, admin, id.toUpperCase());
    await getEnquiry(db, second, id);
    expect(await events(id)).toEqual([
      ['contact.viewed', admin.userId],
      ['contact.viewed', second.userId],
    ]);
    for (const wrong of ['nothing', randomUUID(), "' or 1=1"])
      expect(await getEnquiry(db, admin, wrong)).toBeNull();
  });

  it('is erased for good once marked, and says who did it', async () => {
    for (const [ending, action] of [
      ['answered', 'contact.answered'],
      ['spam', 'contact.marked_as_spam'],
    ] as const) {
      const { id, input, mark, message } = await asked();
      await deliver(message);
      await settle(id, ending);
      expect(await rowOf(id)).toMatchObject({
        ...empty,
        category: 'partnership',
        settledAs: ending,
        settledBy: admin.userId,
        erasedAt: expect.any(Date),
      });
      const seen = await getEnquiry(db, admin, id);
      expect(seen).toMatchObject({ state: ending, words: null });
      const everything = JSON.stringify(
        [
          seen,
          await db.select().from(auditEvent).where(eq(auditEvent.targetId, id)),
          await db.select().from(notification).where(eq(notification.targetId, id)),
        ],
        (_, value: unknown) => (typeof value === 'bigint' ? String(value) : value),
      );
      expect(everything).not.toContain(mark);
      expect(everything).not.toContain(input.name);
      expect((await list(mark)).total).toBe(0);
      expect(await events(id)).toEqual([[action, admin.userId]]);
      expect((await list(seen!.reference, ending === 'spam' ? 'Spam' : 'Answered')).total).toBe(1);
    }
  });

  it('marked before its email has gone is not emailed any more', async () => {
    const { id, message } = await asked();
    await settle(id, 'spam');
    expect(await deliver(message)).toEqual([]);
    const [left] = await db.select().from(notification).where(eq(notification.id, message));
    expect(left!.status).toBe('cancelled');
  });

  it('is marked once, by one person, in one of two ways', async () => {
    const { id } = await asked();
    for (const input of [
      {},
      { enquiry: id },
      { enquiry: id, ending: 'emailed' },
      { enquiry: 'x', ending: 'spam' },
    ])
      await expect(settleEnquiry(db, admin, input)).rejects.toEqual(refused('invalid_input'));
    await expect(settle(randomUUID())).rejects.toEqual(refused('not_open'));
    const results = await Promise.allSettled([
      settle(id),
      settle(id, 'spam', second),
      settle(id, 'answered', second),
    ]);
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(await events(id)).toHaveLength(1);
    await expect(settle(id)).rejects.toEqual(refused('not_open'));
  });

  it('cannot be marked in the database without erasing it, or marked again', async () => {
    const { id } = await asked();
    const mine = eq(contactEnquiry.id, id);
    const by = { settledAs: 'answered' as const, settledBy: admin.userId };
    for (const change of [
      by,
      { ...empty, erasedAt: new Date(), settledAs: 'answered' as const },
      { ...empty, erasedAt: new Date(), settledBy: admin.userId },
      { ...empty, erasedAt: new Date(), ...by, settledAs: 'other' as 'spam' },
    ])
      await expect(db.update(contactEnquiry).set(change).where(mine)).rejects.toThrow();
    await settle(id);
    for (const change of [{ settledAs: 'spam' as const }, { settledBy: second.userId }])
      await expect(db.update(contactEnquiry).set(change).where(mine)).rejects.toThrow();
  });
});

describe('the order and the numbers', () => {
  it('puts those that wait first, the oldest on top', async () => {
    const mark = randomUUID();
    const newer = await old(2, { subject: mark });
    const older = await old(5, { subject: mark });
    expect((await list(mark)).rows.map(({ id }) => id)).toEqual([older, newer]);
    const all = (await list('')).rows.map(({ state }) => state);
    const firstDone = all.findIndex((state) => state !== 'waiting');
    if (firstDone >= 0) expect(all.slice(firstDone)).not.toContain('waiting');
  });

  it('says how many wait and how many wait too long, and counts spam apart', async () => {
    const before = (await countWaitingEnquiries(db, admin))!;
    const totals = await countEnquiries(db, admin, 30);
    const late = await old(15);
    await old(13);
    expect(await countWaitingEnquiries(db, admin)).toEqual({
      waiting: before.waiting + 2,
      late: before.late + 1,
    });
    expect((await list('', 'Waiting for more than 14 days')).rows.map(({ id }) => id)).toContain(
      late,
    );
    expect(await countEnquiries(db, admin, 30)).toMatchObject({
      total: totals.total + 2,
      spam: totals.spam,
    });
    await settle(late, 'spam');
    expect(await countWaitingEnquiries(db, admin)).toEqual({
      waiting: before.waiting + 1,
      late: before.late,
    });
    expect(await countEnquiries(db, admin, 30)).toMatchObject({
      total: totals.total + 1,
      spam: totals.spam + 1,
    });
  });
});

describe('closing the list again', () => {
  it('erases what was emailed, keeps what was not, and does nothing while it is open', async () => {
    const [gone, stuck, never] = [await asked(), await asked(), await asked()];
    await deliver(gone.message);
    await db
      .update(notification)
      .set({ status: 'cancelled', settledAt: new Date() })
      .where(eq(notification.id, never.message));
    await eraseEmailedEnquiries(db);
    expect((await rowOf(gone.id)).erasedAt).toBeNull();

    settings.current = { ...open, ENQUIRIES_MODE: 'closed' };
    expect(await eraseEmailedEnquiries(db)).toBeGreaterThanOrEqual(1);
    expect(await rowOf(gone.id)).toMatchObject({ ...empty, settledAs: null, settledBy: null });
    for (const kept of [stuck, never]) expect((await rowOf(kept.id)).message).toContain(kept.mark);
    settings.current = { ...open };
    expect((await getEnquiry(db, admin, gone.id))!.state).toBe('emailed');
    const views = and(eq(auditEvent.targetId, gone.id), eq(auditEvent.action, 'contact.viewed'));
    // Nothing personal was left to look at.
    expect(await db.$count(auditEvent, views)).toBe(0);
  });
});
