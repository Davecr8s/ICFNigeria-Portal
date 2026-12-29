import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/contact/route';
import { askContact, contactOpen } from '@/modules/notifications';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { auditEvent, notification, contactEnquiry } from '@/platform/database/schema';
import type { EmailMessage } from '@/platform/email/email';
import { stopSender } from '@/platform/jobs/client';
import { createDelivery } from '@/platform/messages/deliver';
import { keepHouse } from '@/worker/housekeeping';

// Website step W08: an enquiry from the Contact page. The same promises as for a question to support.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const real = await original<typeof import('@/platform/config/env')>();
  return { ...real, getEnv: () => ({ ...real.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const origin = process.env.APP_URL!;
const open: Partial<Env> = {
  CONTACT_EMAIL: 'contact@example.test',
  EMAIL_MODE: 'capture',
  ENQUIRIES_MODE: 'closed',
};
beforeEach(() => {
  settings.current = { ...open };
});
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

const newEmail = () => `${randomUUID()}@example.test`;
const words = (more: Record<string, unknown> = {}) => ({
  name: 'Ada Example',
  email: newEmail(),
  phone: '+234 (0) 800-000',
  category: 'partnership',
  subject: 'No receipt',
  message: 'I paid on Monday.\nWhere is my receipt?',
  website: '',
  ...more,
});
const post = (body: unknown, headers: Record<string, string> = {}) => {
  const text = JSON.stringify(body);
  return POST(
    new Request(`${origin}/api/contact`, {
      method: 'POST',
      body: text,
      headers: { origin, 'content-length': String(Buffer.byteLength(text)), ...headers },
    }),
  );
};
async function asked(more: Record<string, unknown> = {}) {
  const input = words(more);
  expect(await askContact(db, input, randomUUID())).toMatchObject({ result: 'queued' });
  const [row] = await db.select().from(contactEnquiry).where(eq(contactEnquiry.email, input.email));
  const [message] = await db.select().from(notification).where(eq(notification.targetId, row!.id));
  return { input, id: row!.id, row: row!, message: message! };
}
const rowOf = async (id: string) =>
  (await db.select().from(contactEnquiry).where(eq(contactEnquiry.id, id)))[0]!;
const statusOf = async (id: string) =>
  (await db.select().from(notification).where(eq(notification.id, id)))[0]!.status;

describe('an enquiry from the Contact page', () => {
  it('goes to the mailbox for enquiries only, once, and is then erased where their list is closed', async () => {
    const { input, id, message } = await asked();
    expect(message).toMatchObject({ recipientMailbox: 'enquiries', recipientUserId: null });
    const sent: EmailMessage[] = [];
    const send = createDelivery(db, { send: async (one) => void sent.push(one) });
    await send({ notificationId: message.id });
    await send({ notificationId: message.id });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe('contact@example.test');
    for (const part of [
      input.name,
      input.phone,
      input.email,
      input.subject,
      'Where is my receipt?',
    ])
      expect(sent[0]!.text).toContain(part);
    expect(await rowOf(id)).toMatchObject({
      category: 'partnership',
      fullName: null,
      email: null,
      phone: null,
      subject: null,
      message: null,
      erasedAt: expect.any(Date),
    });
    expect(await statusOf(message.id)).toBe('sent');
  });

  it('is kept while it cannot be sent, and goes later with the same key', async () => {
    const { input, id, message } = await asked();
    const down = createDelivery(db, { send: () => Promise.reject(new Error('down')) });
    await expect(down({ notificationId: message.id })).rejects.toThrow('not_sent');
    expect((await rowOf(id)).message).toBe(input.message);
    // The mailbox was taken out of the settings: the message waits, also at the next round.
    settings.current = { ...open, CONTACT_EMAIL: undefined };
    await createDelivery(db, { send: vi.fn() })({ notificationId: message.id });
    expect(await statusOf(message.id)).toBe('held');
    await db.execute(sql`update pgboss.job set state = 'completed' where id = ${message.id}`);
    const waiting = async () =>
      (
        await db.execute(
          sql`select 1 from pgboss.job where data->>'notificationId' = ${message.id} and state = 'created'`,
        )
      ).rowCount;
    await keepHouse(db, { email: true, files: false, mailboxes: ['support'] });
    expect(await waiting()).toBe(0);
    await keepHouse(db, { email: true, files: false, mailboxes: ['support', 'enquiries'] });
    expect(await waiting()).toBe(1);
    settings.current = { ...open };
    const send = vi.fn(async () => {});
    await createDelivery(db, { send })({ notificationId: message.id });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ key: `contact.asked-${message.id}` }),
    );
  });

  it('is written down without a name, an address or the words', async () => {
    const { input, id } = await asked();
    const [event] = await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.action, 'contact.asked'), eq(auditEvent.targetId, id)));
    expect(event).toMatchObject({ actorId: null, metadata: { category: 'partnership' } });
    expect(JSON.stringify([event!.targetId, event!.reason, event!.metadata])).not.toMatch(
      new RegExp(`${input.email}|Ada|receipt`),
    );
  });

  it('is refused by name of each wrong field, and then nothing is kept', async () => {
    const before = await db.$count(contactEnquiry);
    const wrong = await post(
      words({
        name: ' ',
        email: 'x',
        phone: 'call me',
        category: 'secrets',
        subject: '',
        message: 'x'.repeat(2001),
      }),
    );
    expect(wrong.status).toBe(400);
    const { result, fields } = (await wrong.json()) as { result: string; fields: string[] };
    expect(result).toBe('invalid');
    expect(fields.sort()).toEqual(['category', 'email', 'message', 'name', 'phone', 'subject']);
    for (const body of [null, 'text', 7, []]) expect((await post(body)).status).toBe(400);
    expect(await db.$count(contactEnquiry)).toBe(before);
  });

  it('is refused from another site, when it is too long, and from a program that fills in everything', async () => {
    const before = await db.$count(contactEnquiry);
    expect((await post(words(), { origin: 'https://other.example.test' })).status).toBe(403);
    expect((await post(words(), { 'content-length': '20000' })).status).toBe(400);
    const trapped = await post(words({ website: 'https://spam.example.test' }));
    expect([trapped.status, await trapped.json()]).toEqual([400, { result: 'refused' }]);
    expect(await db.$count(contactEnquiry)).toBe(before);
  });

  it('needs no telephone number, and takes only a real one', async () => {
    const { row } = await asked({ phone: ' ' });
    expect(row.phone).toBeNull();
    const { row: given } = await asked({ phone: ' 0800  000 000 ' });
    expect(given.phone).toBe('0800 000 000');
    for (const phone of ['12345', '------', '+'.repeat(9), '1'.repeat(41)])
      expect(await askContact(db, words({ phone }), randomUUID())).toEqual({
        result: 'invalid',
        fields: ['phone'],
      });
  });

  it('is limited for each network and each address', async () => {
    const network = randomUUID();
    const results = [];
    for (let i = 0; i < 6; i++) results.push((await askContact(db, words(), network)).result);
    expect(results).toEqual([...Array(5).fill('queued'), 'too_many']);
    const email = newEmail();
    const same = [];
    for (let i = 0; i < 6; i++)
      same.push((await askContact(db, words({ email }), randomUUID())).result);
    expect(same.at(-1)).toBe('too_many');
  });

  it('is never said to be sent while there is no mailbox or no email', async () => {
    const before = await db.$count(contactEnquiry);
    for (const missing of [{ CONTACT_EMAIL: undefined }, { EMAIL_MODE: 'disabled' as const }]) {
      settings.current = { ...open, ...missing };
      expect(contactOpen()).toBe(false);
      const answer = await post(words());
      expect([answer.status, await answer.json()]).toEqual([403, { result: 'closed' }]);
    }
    expect(await db.$count(contactEnquiry)).toBe(before);
  });

  it('can be erased, and never changed, half erased or deleted', async () => {
    const { id } = await asked();
    const mine = eq(contactEnquiry.id, id);
    const erased = { fullName: null, email: null, phone: null, subject: null, message: null };
    for (const change of [
      { message: 'Something else' },
      { message: null },
      { ...erased },
      { erasedAt: new Date() },
      { ...erased, erasedAt: new Date(), category: 'other' as const },
    ])
      await expect(db.update(contactEnquiry).set(change).where(mine)).rejects.toThrow();
    await expect(db.delete(contactEnquiry).where(mine)).rejects.toThrow();
    await db
      .update(contactEnquiry)
      .set({ ...erased, erasedAt: new Date() })
      .where(mine);
    await expect(
      db.update(contactEnquiry).set({ message: 'Back again' }).where(mine),
    ).rejects.toThrow();
  });
});
