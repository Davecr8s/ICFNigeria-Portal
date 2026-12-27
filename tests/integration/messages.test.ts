import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import {
  countUnread,
  getInbox,
  getJobOverview,
  markAllRead,
  retryFailedJob,
} from '@/modules/notifications';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  notification,
  optionalMessageChoice,
  user,
  verification,
} from '@/platform/database/schema';
import type { EmailMessage } from '@/platform/email/email';
import { createBoss, stopSender } from '@/platform/jobs/client';
import { runQueue } from '@/platform/jobs/run';
import { createDelivery } from '@/platform/messages/deliver';
import type { MessageKindName } from '@/platform/messages/kinds';
import { mayReceive, queueMessage } from '@/platform/messages/queue';
import { roles } from '@/platform/permissions/roles';
import { keepHouse } from '@/worker/housekeeping';
import { actorWith } from '../actor';
import { browser, createPerson } from './people';

const db = getDatabase();
const admin = actorWith(['it_admin']);
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

/** Accepts each key once, as the email provider must (D18). */
function provider() {
  const accepted = new Map<string, EmailMessage>();
  let calls = 0;
  return {
    accepted,
    calls: () => calls,
    send: async (message: EmailMessage) => {
      calls += 1;
      if (!accepted.has(message.key)) accepted.set(message.key, message);
    },
  };
}
async function newMessage(kind: MessageKindName = 'auth.password_reset') {
  const person = await createPerson('member');
  const key = randomUUID();
  const ask = () =>
    db.transaction((tx) =>
      queueMessage(tx, { kind, to: person.id, about: ['user', person.id], key }),
    );
  expect(await ask()).toBe(true);
  const [row] = await db
    .select()
    .from(notification)
    .where(eq(notification.recipientUserId, person.id));
  return { id: row!.id, person, ask };
}
const row = async (id: string) =>
  (await db.select().from(notification).where(eq(notification.id, id)))[0]!;
const jobs = async (id: string) =>
  (
    await db.execute<{ id: string; name: string; state: string; data: object; output: unknown }>(
      sql`select id, name, state, data, output from pgboss.job where data::text like ${`%${id}%`}`,
    )
  ).rows;

describe('queueing a message', () => {
  it('stores no address, link or words, and asking twice makes one', async () => {
    const { id, person, ask } = await newMessage();
    expect(await ask()).toBe(false);
    expect(await jobs(id)).toMatchObject([{ name: 'message.send', data: { notificationId: id } }]);
    const stored = JSON.stringify([await row(id), await jobs(id)]);
    expect(stored).not.toContain(person.email);
    expect(stored).not.toMatch(/http|token/);
  });

  it('leaves no usable link in the database when a person asks for one', async () => {
    const person = await createPerson('member');
    await browser().post('/request-password-reset', { email: person.email });
    await expect
      .poll(() => db.select().from(notification).where(eq(notification.recipientUserId, person.id)))
      .toHaveLength(1);
    expect(await db.select().from(verification).where(eq(verification.value, person.id))).toEqual(
      [],
    );
  });

  it('undoes the message with the change it is about', async () => {
    const person = await createPerson('member');
    await expect(
      db.transaction(async (tx) => {
        await queueMessage(tx, {
          kind: 'access.invited',
          to: person.id,
          about: ['user', person.id],
          key: 'x',
        });
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    expect(
      await db.select().from(notification).where(eq(notification.recipientUserId, person.id)),
    ).toEqual([]);
  });
});

describe('sending a message', () => {
  it('sends once when two workers and repeats try', async () => {
    const { id, person } = await newMessage();
    const service = provider();
    const send = createDelivery(db, service);
    await Promise.allSettled([1, 2, 3].map(() => send({ notificationId: id })));
    expect(await send({ notificationId: id })).toBe('nothing_to_send');
    expect(service.calls()).toBe(1);
    expect([...service.accepted.values()][0]).toMatchObject({ to: person.email });
    expect(await row(id)).toMatchObject({ status: 'sent', attempts: 1, lastError: null });
  });

  it('tries again after a failure, with the same key and no copy of the provider’s words', async () => {
    const { id, person } = await newMessage();
    const service = provider();
    const down = createDelivery(db, {
      send: () => Promise.reject(new Error(`refused ${person.email}`)),
    });
    await expect(down({ notificationId: id })).rejects.toThrow(/^not_sent$/);
    expect(await row(id)).toMatchObject({ status: 'queued', lastError: 'not_sent' });
    await createDelivery(db, service)({ notificationId: id });
    expect(await row(id)).toMatchObject({ status: 'sent', attempts: 2 });
    expect([...service.accepted.keys()]).toEqual([`auth.password_reset-${id}`]);
  });

  it('leaves out everybody who is not a tester, on staging', async () => {
    const { getEnv } = await import('@/platform/config/env');
    const original = { ...getEnv() };
    const [known, stranger] = [await newMessage(), await newMessage()];
    const service = provider();
    // The invented people of these tests have addresses that no server accepts.
    for (const { person } of [known, stranger])
      await db
        .update(user)
        .set({ email: person.email.replace(/@.*/, '@tester.internal') })
        .where(eq(user.id, person.id));
    try {
      Object.assign(getEnv(), {
        APP_ENV: 'staging',
        TESTER_EMAILS: [known.person.email.replace(/@.*/, '@tester.internal').toLowerCase()],
      });
      const send = createDelivery(db, service);
      expect(await send({ notificationId: known.id })).toBe('sent');
      expect(await send({ notificationId: stranger.id })).toBe('not_a_tester');
    } finally {
      Object.assign(getEnv(), original);
    }
    expect(service.calls()).toBe(1);
    expect(await row(stranger.id)).toMatchObject({
      status: 'cancelled',
      lastError: 'not_a_tester',
    });
  });

  it('makes no second copy when the worker stops just after sending', async () => {
    const { id } = await newMessage();
    const service = provider();
    // The provider accepts it, but the worker never learns that.
    await createDelivery(db, {
      send: async (message) => {
        await service.send(message);
        throw new Error('connection lost');
      },
    })({ notificationId: id }).catch(() => undefined);
    await db
      .update(notification)
      .set({ status: 'sending', claimedAt: new Date() })
      .where(eq(notification.id, id));
    const send = createDelivery(db, service);
    await expect(send({ notificationId: id })).rejects.toThrow('being_sent');
    await db
      .update(notification)
      .set({ claimedAt: new Date(Date.now() - 200_000) })
      .where(eq(notification.id, id));
    expect(await send({ notificationId: id })).toBe('sent');
    expect(service.calls()).toBe(2);
    expect(service.accepted.size).toBe(1);
  });

  it('makes the link when it sends, and the link works', async () => {
    const { id } = await newMessage('access.invited');
    const service = provider();
    await createDelivery(db, service)({ notificationId: id });
    const token = [...service.accepted.values()][0]!.text.match(/token=(\w+)/)![1];
    const answer = await browser().post('/reset-password', {
      token,
      newPassword: 'a-new-synthetic-one',
    });
    expect(answer.status).toBe(200);
  });

  it('holds messages while no service is connected, then sends them', async () => {
    const { id } = await newMessage('access.invited');
    expect(await createDelivery(db, null)({ notificationId: id })).toBe('not_configured');
    expect((await row(id)).status).toBe('held');
    expect((await getJobOverview(db, admin)).held).toBeGreaterThan(0);
    // The first job is finished. Once a service exists, housekeeping queues another.
    await db.execute(sql`update pgboss.job set state = 'completed' where id = ${id}`);
    await keepHouse(db, { email: false, files: false });
    expect(await jobs(id)).toHaveLength(1);
    await keepHouse(db, { email: true, files: false });
    await keepHouse(db, { email: true, files: false });
    expect(await jobs(id)).toHaveLength(2);
    await createDelivery(db, provider())({ notificationId: id });
    expect((await row(id)).status).toBe('sent');
  });

  it('drops what no longer makes sense', async () => {
    const service = provider();
    const send = createDelivery(db, service);
    const confirmed = await newMessage('auth.email_confirm');
    expect(await send({ notificationId: confirmed.id })).toBe('not_needed');
    const person = await createPerson('member');
    const [old] = await db
      .insert(notification)
      .values({
        dedupeKey: randomUUID(),
        kind: 'auth.password_reset',
        recipientUserId: person.id,
        targetType: 'user',
        targetId: person.id,
        createdAt: new Date(Date.now() - 25 * 3_600_000),
      })
      .returning();
    expect(await send({ notificationId: old!.id })).toBe('too_old');
    vi.stubEnv('APP_ENV', 'test');
    expect(service.calls()).toBe(0);
    await expect(
      db.update(notification).set({ status: 'queued' }).where(eq(notification.id, old!.id)),
    ).rejects.toThrow();
  });
});

describe('optional messages', () => {
  it('need the latest answer to be yes', async () => {
    const { id: userId } = await createPerson('member');
    const choose = (agreed: boolean, minute: number) =>
      db.insert(optionalMessageChoice).values({
        userId,
        agreed,
        wording: 'test-1',
        chosenAt: new Date(Date.UTC(2026, 0, 1, 0, minute)),
      });
    expect(await mayReceive(db, 'optional', userId)).toBe(false);
    expect(await mayReceive(db, 'transactional', userId)).toBe(true);
    await choose(true, 1);
    expect(await mayReceive(db, 'optional', userId)).toBe(true);
    await choose(false, 2);
    expect(await mayReceive(db, 'optional', userId)).toBe(false);
    expect(await mayReceive(db, 'transactional', userId)).toBe(true);
  });
});

describe('failed jobs', () => {
  it('wait for the super admin, who queues one again with a reason', async () => {
    const { id, person } = await newMessage('access.invited');
    // The real queue, with this message on its last attempt and ahead of what the other tests left there.
    await db.execute(sql`update pgboss.job set retry_limit = 0, priority = 100 where id = ${id}`);
    const boss: PgBoss = createBoss('worker');
    await boss.start();
    const down = createDelivery(db, {
      send: () => Promise.reject(new Error(`refused ${person.email}`)),
    });
    const quiet = { info: vi.fn(), warn: vi.fn() };
    await runQueue(
      boss,
      'message.send',
      async (data) => (data.notificationId === id ? down(data) : 'skipped'),
      quiet,
    );
    const failed = async () =>
      (await jobs(id)).filter(
        (job) => job.name === 'message.send.failed' && job.state === 'created',
      );
    await expect.poll(failed, { timeout: 20_000, interval: 300 }).toHaveLength(1);
    await boss.stop({ graceful: true, timeout: 5_000 });
    const parked = (await failed())[0]!;
    expect(JSON.stringify(await jobs(id))).not.toContain(person.email);
    expect(JSON.stringify(quiet.warn.mock.calls)).not.toContain(person.email);
    expect(JSON.stringify(quiet.warn.mock.calls)).toContain('not_sent');

    await keepHouse(db, { email: true, files: false });
    expect((await row(id)).status).toBe('failed');
    const shown = (await getJobOverview(db, admin)).failed.find((job) => job.id === parked.id);
    expect(shown).toMatchObject({ queue: 'message.send', code: 'not_sent', canRetry: true });

    const input = { jobId: parked.id, reason: 'The service is back' };
    for (const role of roles.filter((name) => name !== 'it_admin')) {
      await expect(retryFailedJob(db, actorWith([role]), input), role).rejects.toThrow(
        'not_allowed',
      );
      await expect(getJobOverview(db, actorWith([role])), role).rejects.toThrow('not_allowed');
    }
    await expect(retryFailedJob(db, admin, { ...input, reason: '' })).rejects.toThrow(
      'invalid_input',
    );
    const { id: userId } = await createPerson('it_admin');
    const person2 = { ...admin, userId };
    const twice = await Promise.allSettled([
      retryFailedJob(db, person2, input),
      retryFailedJob(db, person2, input),
    ]);
    expect(twice.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    const service = provider();
    const send = createDelivery(db, service);
    await send({ notificationId: id });
    await send({ notificationId: id });
    expect(service.accepted.size).toBe(1);
    expect((await row(id)).status).toBe('sent');
    const [event] = await db.select().from(auditEvent).where(eq(auditEvent.action, 'job.retried'));
    expect(event).toMatchObject({ actorId: userId, targetId: id, reason: 'The service is back' });
  }, 40_000);
});

describe('the Messages page', () => {
  it('shows a person only their own messages and counts the unread ones', async () => {
    const { person } = await newMessage('access.role_changed');
    await newMessage('access.role_changed');
    const actor = actorWith(['member'], { userId: person.id });
    const other = actorWith(['member'], { userId: (await createPerson('member')).id });
    expect(await getInbox(db, actor)).toMatchObject([{ heading: 'Your access has changed' }]);
    expect(await getInbox(db, other)).toEqual([]);
    await markAllRead(db, other);
    expect(await countUnread(db, actor)).toBe(1);
    await markAllRead(db, actor);
    expect(await countUnread(db, actor)).toBe(0);
    expect(await db.select().from(user).where(eq(user.id, person.id))).toHaveLength(1);
  });
});
