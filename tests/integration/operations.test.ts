import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  appendFile,
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  truncate,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { symmetricDecrypt } from 'better-auth/crypto';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertOwnDatabase } from '@/platform/config/startup';
import { getDatabase, type Database } from '@/platform/database/client';
import * as schema from '@/platform/database/schema';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import {
  checkBackup,
  createBackup,
  keyName,
  listBackups,
  removeOldBackups,
  restoreBackup,
} from '../../scripts/backup-set';
import { changeSecret } from '../../scripts/change-secret';
import { checkDatabase, limits, type AlertKey } from '../../scripts/checks';
import { migrateDatabase } from '../../scripts/migrate-database';
import { actorWith } from '../actor';
import { approvedWorkshop, memberPerson, workshopInvoice } from './payments';
import { createPerson, enrol } from './people';

// Step P37. Every person, file, payment and key here is invented.
const db = getDatabase();
const ownerUrl = process.env.DATABASE_MIGRATION_URL!;
const owner = new Pool({ connectionString: ownerUrl, max: 1 });
const asOwner: Database = drizzle(owner, { schema });
const key = randomBytes(32);
let folder: string;
let storage: PrivateStorage;

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'icf-backups-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, path.join(folder, 'storage'));
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await owner.end();
  await db.$client.end();
});

/** Tries something and takes it all back, so that no other test sees it. */
class Undo extends Error {}
const andUndo = (work: (tx: Database) => Promise<void>) =>
  asOwner
    .transaction(async (tx) => {
      await work(tx as unknown as Database);
      throw new Undo();
    })
    .catch((error: unknown) => {
      if (!(error instanceof Undo)) throw error;
    });

describe('the environment of a database', () => {
  it('is written once, and nobody changes it', async () => {
    const rows = await db.select().from(schema.environmentMark);
    expect(rows.map((row) => row.name)).toEqual(['test']);
    for (const change of [
      sql`update environment_mark set name = 'production'`,
      sql`delete from environment_mark`,
      sql`truncate environment_mark`,
      sql`insert into environment_mark (only, name) values (false, 'production')`,
    ])
      for (const who of [db, asOwner]) await expect(who.execute(change)).rejects.toThrow();
    await expect(
      db.execute(sql`insert into environment_mark (name) values ('test')`),
    ).rejects.toThrow();
  });

  it('stops the portal and the migration of any other environment', async () => {
    await expect(assertOwnDatabase(db, 'test')).resolves.toBeUndefined();
    for (const other of ['development', 'staging', 'production'] as const) {
      await expect(assertOwnDatabase(db, other)).rejects.toThrow(`Refusing to run in ${other}`);
      await expect(migrateDatabase(ownerUrl, process.env.DATABASE_URL!, other)).rejects.toThrow(
        `Refusing to migrate for ${other}: this database belongs to test`,
      );
    }
  });
});

describe('what the monitor counts', () => {
  const rows = async (tx: Database, query: ReturnType<typeof sql>) =>
    (await tx.execute<{ id: string }>(query)).rows[0]!.id;
  const minutes = (count: number) => sql`now() - make_interval(mins => ${count})`;
  const job = (tx: Database, name: string, state: string, at: ReturnType<typeof sql>) =>
    tx.execute(sql`insert into pgboss.job (name, state, start_after, started_on)
      values (${name}, ${state}, ${at}, ${at})`);
  const message = (tx: Database, status: string, age: number, byEmail = true) =>
    tx.execute(sql`insert into notification (dedupe_key, kind, target_type, target_id, status, by_email, in_portal, created_at, settled_at)
      values (${randomUUID()}, 'invented', 'invented', 'x', ${status}, ${byEmail}, true, ${minutes(age)},
        ${status === 'queued' ? null : minutes(age)})`);
  let bill: string;
  beforeAll(async () => {
    const finance = actorWith(['finance_director'], {
      userId: (await createPerson('finance_director')).id,
    });
    const president = actorWith(['president'], {
      userId: (await createPerson('president')).id,
    });
    const rule = await approvedWorkshop(finance, president);
    bill = (await workshopInvoice(finance, rule, (await memberPerson()).id)).id;
  });
  const attempt = async (tx: Database, status: string, age: number, hold: string | null = null) =>
    rows(
      tx,
      sql`insert into payment_attempt (invoice_id, provider, provider_reference, amount_minor, currency, status, created_at, hold_reason)
        values (${bill}, 'mock', ${randomUUID()}, 100, 'NGN', ${status}, ${minutes(age)}, ${hold}) returning id`,
    );
  const notice = (tx: Database, outcome: string, age: number, on: string | null = null) =>
    tx.execute(sql`insert into provider_event (provider, event_key, kind, outcome, received_at, attempt_id, hold_reason)
      values ('mock', ${randomUUID()}, 'invented', ${outcome}, ${minutes(age)}, ${on},
        ${outcome === 'held' ? schema.providerEvent.holdReason.enumValues[0] : null})`);
  const file = (tx: Database, age: number) =>
    tx.execute(sql`insert into stored_file (kind, storage_key, original_name, content_type, byte_size, sha256, created_at)
      values ('credential', ${randomUUID()}, 'a.pdf', 'application/pdf', 1, ${'0'.repeat(64)}, ${minutes(age)})`);

  /** [alert, what makes it, how much it adds]. A nought is something that must not be reported. */
  const cases: [AlertKey, string, (tx: Database) => Promise<unknown>, number][] = [
    [
      'jobs.late',
      'waits',
      (tx) => job(tx, 'email.send', 'created', minutes(limits.jobMinutes + 1)),
      1,
    ],
    [
      'jobs.late',
      'waits a little',
      (tx) => job(tx, 'email.send', 'created', minutes(limits.jobMinutes - 1)),
      0,
    ],
    [
      'jobs.late',
      'is planned for later',
      (tx) => job(tx, 'email.send', 'retry', sql`now() + interval '1 hour'`),
      0,
    ],
    [
      'jobs.late',
      'hangs',
      (tx) => job(tx, 'email.send', 'active', minutes(limits.jobMinutes + 1)),
      1,
    ],
    ['jobs.late', 'is done', (tx) => job(tx, 'email.send', 'completed', minutes(600)), 0],
    [
      'jobs.failed',
      'failed for good',
      (tx) => job(tx, 'email.send.failed', 'created', minutes(600)),
      1,
    ],
    ['mail.late', 'waits', (tx) => message(tx, 'queued', limits.mailMinutes + 1), 1],
    ['mail.late', 'waits a little', (tx) => message(tx, 'queued', limits.mailMinutes - 1), 0],
    ['mail.late', 'is no email', (tx) => message(tx, 'queued', 600, false), 0],
    ['mail.failed', 'failed today', (tx) => message(tx, 'failed', 60), 1],
    ['mail.failed', 'failed two days ago', (tx) => message(tx, 'failed', 2 * 24 * 60), 0],
    [
      'payments.notices',
      'nobody worked on',
      (tx) => notice(tx, 'received', limits.noticeMinutes + 1),
      1,
    ],
    ['payments.notices', 'has just come', (tx) => notice(tx, 'received', 1), 0],
    ['payments.check', 'is held', (tx) => notice(tx, 'held', 1), 1],
    ['payments.check', 'is another amount', (tx) => attempt(tx, 'mismatched', 1), 1],
    [
      'payments.check',
      'is another amount, with its notice held, counted once',
      async (tx) => notice(tx, 'held', 1, await attempt(tx, 'mismatched', 1)),
      1,
    ],
    [
      'payments.check',
      'is confirmed and could not be recorded',
      (tx) => attempt(tx, 'verified', 1, schema.paymentAttempt.holdReason.enumValues[0]),
      1,
    ],
    ['payments.check', 'goes well', (tx) => attempt(tx, 'verified', 1), 0],
    [
      'payments.provider',
      'gets no answer',
      (tx) => attempt(tx, 'pending', limits.providerMinutes + 1),
      1,
    ],
    ['payments.provider', 'has just started', (tx) => attempt(tx, 'started', 1), 0],
    ['files.late', 'waits for its check', (tx) => file(tx, limits.fileMinutes + 1), 1],
    ['files.late', 'has just come', (tx) => file(tx, 1), 0],
  ];
  it.each(cases)('%s: one that %s', async (alert, _what, make, more) => {
    await andUndo(async (tx) => {
      // Rows of another moment, which the rules of the portal do not let anybody write.
      for (const table of ['notification', 'payment_attempt', 'provider_event', 'stored_file'])
        await tx.execute(sql.raw(`alter table ${table} disable trigger user`));
      const before = await checkDatabase(tx);
      await make(tx);
      const after = await checkDatabase(tx);
      expect(after[alert]! - before[alert]!).toBe(more);
      // Nothing else changes, or a person would look in the wrong place.
      const others = (found: typeof after) => ({ ...found, [alert]: 0 });
      expect(others(after)).toEqual(others(before));
    });
  });

  it('worker.silent: notices when the worker last looked', async () => {
    await andUndo(async (tx) => {
      const look = async (at: ReturnType<typeof sql>) => {
        await tx.execute(sql`update pgboss.queue set monitor_on = ${at}`);
        return (await checkDatabase(tx))['worker.silent'];
      };
      expect(await look(minutes(1))).toBe(0);
      expect(await look(minutes(limits.workerMinutes + 1))).toBe(1);
      expect(await look(sql`null`)).toBe(1);
    });
  });

  it('works with the limited login of the portal, and returns numbers only', async () => {
    const found = await checkDatabase(db);
    expect(Object.keys(found)).toHaveLength(10);
    for (const value of Object.values(found)) expect(Number.isInteger(value)).toBe(true);
  });
});

describe('an encrypted backup', () => {
  const directory = () => path.join(folder, 'backups');
  const body = Buffer.from('Invented private file. '.repeat(50));
  let made: Awaited<ReturnType<typeof createBackup>>;
  const make = (more = {}) =>
    createBackup({ directory: directory(), environment: 'test', key, ownerUrl, storage, ...more });

  beforeAll(async () => {
    const storageKey = `clean/${randomUUID()}`;
    await storage.put(storageKey, body);
    const sha256 = createHash('sha256').update(body).digest('hex');
    await andKeep(storageKey, sha256);
    made = await make();
  }, 60_000);
  /** A checked file, as the worker leaves it. */
  async function andKeep(storageKey: string, sha256: string) {
    const [row] = await db
      .insert(schema.storedFile)
      .values({
        kind: 'credential',
        storageKey,
        originalName: 'invented.pdf',
        contentType: 'application/pdf',
        byteSize: body.byteLength,
        sha256,
      })
      .returning();
    await db
      .update(schema.storedFile)
      .set({
        scanStatus: 'clean',
        checkedAt: new Date(),
        releasedType: 'application/pdf',
        releasedSize: body.byteLength,
        releasedSha256: sha256,
      })
      .where(eq(schema.storedFile.id, row!.id));
  }

  /** Copies the backup, changes one thing in the copy, and says what the check answers. */
  async function after(change: (copy: string) => Promise<unknown>) {
    const parent = await mkdtemp(path.join(folder, 'changed-'));
    const copy = path.join(parent, path.basename(made.folder));
    await cp(made.folder, copy, { recursive: true });
    await change(copy);
    return checkBackup(copy, key).then(
      () => 'whole',
      (error: Error) => error.message,
    );
  }

  it('opens with its key, and holds the file', async () => {
    expect(await checkBackup(made.folder, key)).toEqual(made.about);
    expect(made.about.files).toBeGreaterThanOrEqual(1);
    expect(await readdir(directory())).toEqual([made.about.id]);
  });

  it('shows nothing about anybody to someone without the key', async () => {
    const person = await createPerson('member');
    const { folder: next } = await make();
    for (const name of await readdir(next, { recursive: true })) {
      if (name === 'files') continue;
      const bytes = await readFile(path.join(next, name));
      for (const word of [person.email, 'example.test', 'Invented private file', 'PGDMP', 'member'])
        expect(bytes.includes(word), `${name} ${word}`).toBe(false);
    }
    const about = await readFile(path.join(next, 'about.json'), 'utf8');
    expect(about).toContain(keyName(key));
    expect(about).not.toContain(key.toString('hex').slice(0, 12));
    await rm(next, { recursive: true });
  }, 60_000);

  it('does not open with another key', async () => {
    await expect(checkBackup(made.folder, randomBytes(32))).rejects.toThrow('needs another key');
  });

  it('notices a part that was changed, cut short, longer, exchanged or lost', async () => {
    const part = 'files/000001.enc';
    const first = async (copy: string) =>
      path.join(copy, 'files', (await readdir(path.join(copy, 'files')))[0]!);
    const flip = async (file: string, at: number) => {
      const bytes = await readFile(file);
      bytes[at < 0 ? bytes.length + at : at]! ^= 1;
      await writeFile(file, bytes);
    };
    expect(await after(async () => undefined)).toBe('whole');
    for (const name of ['records.enc', 'contents.enc'])
      for (const at of [0, 10, 60, -1])
        expect(await after((copy) => flip(path.join(copy, name), at)), `${name} ${at}`).toMatch(
          /damaged/,
        );
    expect(await after(async (copy) => flip(await first(copy), 50))).toMatch(/damaged/);
    expect(await after(async (copy) => truncate(await first(copy), 60))).toMatch(/damaged/);
    expect(await after((copy) => truncate(path.join(copy, 'records.enc'), 5))).toMatch(/damaged/);
    expect(await after((copy) => appendFile(path.join(copy, 'records.enc'), 'x'))).toMatch(
      /damaged/,
    );
    expect(await after(async (copy) => rm(await first(copy)))).toMatch(/missing/);
    expect(await after((copy) => rm(path.join(copy, 'records.enc')))).toMatch(/missing/);
    expect(
      await after(async (copy) => copyFile(path.join(copy, 'contents.enc'), await first(copy))),
      part,
    ).toMatch(/damaged/);
    // A whole part, made with the same key, but of another night.
    const other = await make();
    const older = path.join(other.folder, 'records.enc');
    expect(await after((copy) => copyFile(older, path.join(copy, 'records.enc')))).toMatch(
      /damaged/,
    );
    await rm(other.folder, { recursive: true });
    expect(await after((copy) => rm(path.join(copy, 'about.json')))).toMatch(/not a finished/);
    expect(await after((copy) => writeFile(path.join(copy, 'about.json'), '{'))).toMatch(
      /not a finished/,
    );
  }, 60_000);

  it('is refused for a database of another environment, and leaves nothing behind', async () => {
    const before = await readdir(directory());
    await expect(make({ environment: 'production' })).rejects.toThrow(
      'does not belong to production',
    );
    expect(await readdir(directory())).toEqual(before);
  });

  it('says when a file is missing from storage', async () => {
    await andKeep(`clean/${randomUUID()}`, 'a'.repeat(64));
    // One bad name must not cost everybody else their backup.
    await andKeep(`Not A Name ${randomUUID()}`, 'a'.repeat(64));
    const next = await make();
    expect(next.about.missing).toBe(made.about.missing + 2);
    expect(next.about.files).toBe(made.about.files);
    await rm(next.folder, { recursive: true });
  }, 60_000);

  it('keeps every record without a storage service, and counts the files as missing', async () => {
    const next = await make({ storage: null });
    expect(next.about.files).toBe(0);
    expect(next.about.missing).toBe(made.about.missing + made.about.files + 2);
    expect(await checkBackup(next.folder, key)).toEqual(next.about);
    await rm(next.folder, { recursive: true });
  }, 60_000);

  it('fails, and leaves nothing behind, when storage does not answer', async () => {
    const before = await readdir(directory());
    const down = { ...storage, get: () => Promise.reject(new Error('storage is down')) };
    await expect(make({ storage: down })).rejects.toThrow('storage is down');
    expect(await readdir(directory())).toEqual(before);
  }, 60_000);

  it('is never restored over records or files', async () => {
    const files = path.join(folder, 'target');
    const target = { folder: made.folder, key, targetUrl: ownerUrl };
    await expect(restoreBackup({ ...target, filesFolder: files })).rejects.toThrow(
      'The database to restore into is not empty',
    );
    await expect(restoreBackup({ ...target, filesFolder: folder })).rejects.toThrow(
      'The folder for the files is not empty',
    );
    expect(await db.$count(schema.environmentMark)).toBe(1);
  }, 60_000);

  it('is removed only after the agreed period, and three whole ones always stay', async () => {
    const place = await mkdtemp(path.join(folder, 'old-'));
    const now = Date.UTC(2026, 11, 26);
    const add = async (name: string, days: number, missing = 0, environment = 'staging') => {
      const id = `icf-${environment}-20260101T000000Z-${name}`;
      await mkdir(path.join(place, id));
      const takenAt = new Date(now - days * 86_400_000).toISOString();
      const about = { id, environment, takenAt, key: 'x', files: 0, missing, bytes: 0 };
      await writeFile(path.join(place, id, 'about.json'), JSON.stringify(about));
      return id;
    };
    await add('aaaaa1', 400);
    await add('aaaaa2', 300);
    const broken = await add('broken', 100, 5);
    // Two whole ones and one that is not: nothing may go.
    expect(await removeOldBackups(place, 'staging', 30, now)).toEqual([]);
    await add('aaaaa3', 200);
    expect(await removeOldBackups(place, 'staging', 30, now)).toEqual([broken]);
    await add('aaaaa4', 5);
    const other = await add('other1', 900, 0, 'production');
    await mkdir(path.join(place, 'holiday-photos'));
    expect(await removeOldBackups(place, 'staging', undefined, now)).toEqual([]);
    expect(await removeOldBackups(place, 'staging', 401, now)).toEqual([]);
    expect(await removeOldBackups(place, 'staging', 30, now)).toEqual([
      'icf-staging-20260101T000000Z-aaaaa1',
    ]);
    const left = await readdir(place);
    expect(left).toHaveLength(5);
    expect(left).toEqual(expect.arrayContaining([other, 'holiday-photos']));
    expect((await listBackups(place, 'staging')).map((one) => one.id.slice(-6))).toEqual([
      'aaaaa4',
      'aaaaa3',
      'aaaaa2',
    ]);
  });
});

describe('a change of the secret', () => {
  const next = randomBytes(32).toString('hex');
  it('keeps the codes of everyone, ends every session and is recorded', async () => {
    const old = process.env.AUTH_SECRET!;
    const person = await createPerson('membership_director');
    const { backupCodes } = await enrol(person.email);
    const mine = eq(schema.twoFactor.userId, person.id);
    const [before] = await db.select().from(schema.twoFactor).where(mine);
    const plain = await symmetricDecrypt({ key: old, data: before!.secret });
    await andUndo(async (tx) => {
      await tx.execute(sql`delete from two_factor where user_id <> ${person.id}`);
      await expect(changeSecret(tx, old, old)).rejects.toThrow('the same');
      // A wrong old secret changes nothing, not even the sessions.
      const sessions = await tx.$count(schema.session);
      expect(sessions).toBeGreaterThan(0);
      await expect(changeSecret(tx, 'f'.repeat(64), next)).rejects.toThrow('Nothing was changed');
      expect(await tx.$count(schema.session)).toBe(sessions);
      expect(await tx.select().from(schema.twoFactor)).toEqual([before]);

      expect(await changeSecret(tx, old, next)).toEqual({ people: 1, sessions });
      const [after] = await tx.select().from(schema.twoFactor).where(mine);
      expect(await symmetricDecrypt({ key: next, data: after!.secret })).toBe(plain);
      const codes = await symmetricDecrypt({ key: next, data: after!.backupCodes });
      expect(JSON.parse(codes)).toEqual(backupCodes);
      await expect(symmetricDecrypt({ key: old, data: after!.secret })).rejects.toThrow();
      expect(await tx.$count(schema.session)).toBe(0);
      const [event] = await tx
        .select()
        .from(schema.auditEvent)
        .where(eq(schema.auditEvent.action, 'secret.changed'));
      expect(event).toMatchObject({ targetId: 'AUTH_SECRET', metadata: { people: 1, sessions } });
      expect(JSON.stringify(event!.metadata)).not.toContain(next);
    });
    expect(await db.select().from(schema.twoFactor).where(mine)).toEqual([before]);
  });

  it('is refused while the portal or the worker runs', async () => {
    // This test's own connections are what a running portal would have.
    const second = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
    await db.execute(sql`select 1`);
    try {
      await expect(
        changeSecret(drizzle(second, { schema }), process.env.AUTH_SECRET!, next),
      ).rejects.toThrow('Stop the portal and the worker first');
    } finally {
      await second.end();
    }
  });
});
