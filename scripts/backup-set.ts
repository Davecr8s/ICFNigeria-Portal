/**
 * One encrypted backup: every record and every private file at one moment. A backup is a folder. Its parts are
 * encrypted with AES-256-GCM, each with a key of its own that comes from BACKUP_KEY, so a part that was changed, cut
 * short or moved to another place does not open. `about.json` is readable and says nothing about anybody.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  randomInt,
} from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PassThrough, Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Client } from 'pg';
import { z } from 'zod';
import { quarantineKey } from '../src/platform/files/upload';
import { createStorage, isStorageKey, type PrivateStorage } from '../src/platform/storage/storage';
import { pictureWith, type Picture } from './picture';
import { runPostgres, startPostgres } from './postgres';

/** A reason in our own words. It never names a person or a file. */
export class BackupError extends Error {}

const magic = Buffer.from('ICFBK1');
const [saltBytes, tagBytes] = [32, 16];
const headBytes = magic.length + saltBytes;

const cipherOf = (key: Buffer, salt: Buffer, name: string) => {
  const made = Buffer.from(hkdfSync('sha256', key, salt, `icf-backup ${name}`, 44));
  return { key: made.subarray(0, 32), iv: made.subarray(32) };
};

/** Says which key a backup needs, without telling anything about the key. */
export const keyName = (key: Buffer) =>
  createHash('sha256').update('icf-backup-key').update(key).digest('hex').slice(0, 12);

async function seal(source: Readable, file: string, key: Buffer, name: string) {
  const salt = randomBytes(saltBytes);
  const own = cipherOf(key, salt, name);
  const cipher = createCipheriv('aes-256-gcm', own.key, own.iv).setAAD(Buffer.from(name));
  const out = createWriteStream(file, { flags: 'wx', mode: 0o600 });
  out.write(Buffer.concat([magic, salt]));
  await pipeline(source, cipher, out);
  const end = await open(file, 'a');
  try {
    await end.write(cipher.getAuthTag());
    // On the disk, not only on its way there.
    await end.sync();
  } finally {
    await end.close();
  }
}

/** Opens one part into `target`. Only when this ends well was the part whole, so check first and use it after. */
async function unseal(file: string, key: Buffer, name: string, target: Writable) {
  const handle = await open(file, 'r').catch(() => {
    throw new BackupError('A part of the backup is missing');
  });
  let own, tag, size;
  try {
    size = (await handle.stat()).size;
    if (size < headBytes + tagBytes) throw new BackupError('A part of the backup is damaged');
    const head = Buffer.alloc(headBytes);
    tag = Buffer.alloc(tagBytes);
    await handle.read(head, 0, headBytes, 0);
    await handle.read(tag, 0, tagBytes, size - tagBytes);
    if (!head.subarray(0, magic.length).equals(magic))
      throw new BackupError('A part of the backup is damaged');
    own = cipherOf(key, head.subarray(magic.length), name);
  } finally {
    await handle.close();
  }
  const decipher = createDecipheriv('aes-256-gcm', own.key, own.iv, { authTagLength: tagBytes })
    .setAAD(Buffer.from(name))
    .setAuthTag(tag);
  const empty = size === headBytes + tagBytes;
  const body = empty
    ? Readable.from([])
    : createReadStream(file, { start: headBytes, end: size - tagBytes - 1 });
  await pipeline(body, decipher, target).catch((error: Error) => {
    // Node's words for "the tag is wrong".
    if (/authenticate/.test(error.message))
      throw new BackupError('A part of the backup is damaged, or this is another key');
    throw error;
  });
}
async function unsealToMemory(file: string, key: Buffer, name: string): Promise<Buffer> {
  const parts: Buffer[] = [];
  await unseal(
    file,
    key,
    name,
    new Writable({ write: (part, _, next) => (parts.push(part as Buffer), next()) }),
  );
  return Buffer.concat(parts);
}
const nowhere = () => new Writable({ write: (_part, _encoding, next) => next() });
const sha256 = (body: Uint8Array) => createHash('sha256').update(body).digest('hex');

const aboutShape = z.object({
  id: z.string(),
  environment: z.string(),
  takenAt: z.iso.datetime(),
  key: z.string(),
  files: z.number(),
  /** Files that the records name and storage did not have, or had with other contents. */
  missing: z.number(),
  bytes: z.number(),
});
export type About = z.infer<typeof aboutShape>;
type Kept = { part: string; storageKey: string; sha256: string; size: number };
type Contents = { picture: Picture; files: Kept[] };

const idPattern = /^icf-(development|test|staging|production)-\d{8}T\d{6}Z-[a-z0-9]{6}$/;
const partName = (id: string, part: string) => `${id}/${part}`;

export async function readAbout(folder: string): Promise<About> {
  const id = path.basename(folder);
  const text = await readFile(path.join(folder, 'about.json'), 'utf8').catch(() => '');
  let read: unknown = null;
  try {
    read = JSON.parse(text);
  } catch {
    // Said below.
  }
  const about = aboutShape.safeParse(read);
  if (!idPattern.test(id) || !about.success || about.data.id !== id)
    throw new BackupError('This folder is not a finished backup');
  return about.data;
}

type Wanted = { id: string; key: string; sha256: string; size: string };
/** Files that the portal can still open or has yet to check. What was removed stays removed. */
const wanted = `
  select id, case when scan_status = 'clean' then storage_key end as key,
    coalesce(released_sha256, sha256) as sha256, coalesce(released_size, byte_size)::text as size
  from stored_file where kind is not null and removed_at is null and scan_status <> 'rejected'
  order by id`;

export async function createBackup(options: {
  directory: string;
  environment: string;
  key: Buffer;
  /** The login that owns the tables: only it can read everything. */
  ownerUrl: string;
  /** Null while no storage service is connected. The records are kept, and every file they name counts as missing. */
  storage: PrivateStorage | null;
  now?: Date;
}): Promise<{ folder: string; about: About }> {
  const { directory, environment, key, ownerUrl, storage, now = new Date() } = options;
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const tail = Array.from({ length: 6 }, () => randomInt(36).toString(36)).join('');
  const id = `icf-${environment}-${stamp}-${tail}`;
  const folder = path.join(directory, id);
  const making = `${folder}.partial`;
  await mkdir(path.join(making, 'files'), { recursive: true, mode: 0o700 });

  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const marked = await client.query<{ name: string }>('select name from environment_mark');
    if (marked.rows[0]?.name !== environment)
      throw new BackupError(`The database does not belong to ${environment}`);
    // The records, their fingerprint and the list of files are all of the same moment.
    await client.query('begin isolation level repeatable read read only');
    const { rows: moment } = await client.query<{ name: string }>(
      'select pg_export_snapshot() as name',
    );
    const { child, ended } = startPostgres('pg_dump', ownerUrl, [
      '-Fc',
      `--snapshot=${moment[0]!.name}`,
    ]);
    child.stdin.end();
    const sealed = seal(
      child.stdout,
      path.join(making, 'records.enc'),
      key,
      partName(id, 'records'),
    );
    const [end, written] = await Promise.allSettled([ended, sealed]);
    if (end.status === 'rejected') throw end.reason;
    if (written.status === 'rejected') throw written.reason;
    const picture = await pictureWith(client);
    const { rows } = await client.query<Wanted>(wanted);
    await client.query('commit');

    const files: Kept[] = [];
    let missing = 0;
    for (const [index, row] of rows.entries()) {
      const storageKey = row.key ?? quarantineKey(row.id);
      // A name that storage cannot have means that the file is missing. When storage itself fails, so does the backup.
      const body = storage && isStorageKey(storageKey) ? await storage.get(storageKey) : null;
      if (!body || sha256(body) !== row.sha256) {
        // It may have been checked, replaced or removed since that moment. Only then is this no fault.
        const { rows: still } = await client.query(
          `select 1 from (${wanted}) f where id = $1 and key is not distinct from $2`,
          [row.id, row.key],
        );
        if (still.length) missing += 1;
        continue;
      }
      const part = `files/${String(index + 1).padStart(6, '0')}.enc`;
      await seal(Readable.from([body]), path.join(making, part), key, partName(id, part));
      files.push({ part, storageKey, sha256: row.sha256, size: body.byteLength });
    }
    const contents: Contents = { picture, files };
    await seal(
      Readable.from([Buffer.from(JSON.stringify(contents))]),
      path.join(making, 'contents.enc'),
      key,
      partName(id, 'contents'),
    );
    const about: About = {
      id,
      environment,
      takenAt: now.toISOString(),
      key: keyName(key),
      files: files.length,
      missing,
      bytes: files.reduce(
        (sum, file) => sum + file.size,
        (await stat(path.join(making, 'records.enc'))).size,
      ),
    };
    await writeFile(path.join(making, 'about.json'), `${JSON.stringify(about, null, 2)}\n`);
    // Only a finished backup has its real name.
    await rename(making, folder);
    return { folder, about };
  } catch (error) {
    await rm(making, { recursive: true, force: true });
    throw error;
  } finally {
    await client.end();
  }
}

async function readContents(folder: string, key: Buffer) {
  const about = await readAbout(folder);
  if (about.key !== keyName(key)) throw new BackupError('This backup needs another key');
  const text = await unsealToMemory(
    path.join(folder, 'contents.enc'),
    key,
    partName(about.id, 'contents'),
  );
  return { about, contents: JSON.parse(text.toString()) as Contents };
}

/** Opens every part and compares it with what was written down, without keeping anything. */
export async function checkBackup(folder: string, key: Buffer): Promise<About> {
  const { about, contents } = await readContents(folder, key);
  await unseal(path.join(folder, 'records.enc'), key, partName(about.id, 'records'), nowhere());
  for (const file of contents.files) {
    const body = await unsealToMemory(
      path.join(folder, file.part),
      key,
      partName(about.id, file.part),
    );
    if (sha256(body) !== file.sha256) throw new BackupError('A file in the backup is damaged');
  }
  return about;
}

/** Restores into an empty database and an empty folder, never over anything, and compares every record and file. */
export async function restoreBackup(options: {
  folder: string;
  key: Buffer;
  targetUrl: string;
  filesFolder: string;
}) {
  const { folder, key, targetUrl, filesFolder } = options;
  const about = await checkBackup(folder, key);
  const { contents } = await readContents(folder, key);
  const inside = await readdir(filesFolder).catch(() => []);
  if (inside.length) throw new BackupError('The folder for the files is not empty');
  const client = new Client({ connectionString: targetUrl });
  await client.connect();
  try {
    const { rows } = await client.query<{ n: number }>(
      `select count(*)::int as n from pg_class c join pg_namespace s on s.oid = c.relnamespace
       where c.relkind in ('r', 'p', 'v', 'S') and s.nspname not in ('pg_catalog', 'information_schema')
         and s.nspname not like 'pg\\_%'`,
    );
    if (rows[0]!.n) throw new BackupError('The database to restore into is not empty');

    const started = Date.now();
    const pipe = new PassThrough();
    const [opened, restored] = await Promise.allSettled([
      unseal(path.join(folder, 'records.enc'), key, partName(about.id, 'records'), pipe),
      runPostgres('pg_restore', targetUrl, ['--exit-on-error', '--no-comments'], pipe),
    ]);
    if (restored.status === 'rejected') throw restored.reason;
    if (opened.status === 'rejected') throw opened.reason;

    const storage = createStorage({ STORAGE_MODE: 'local' }, filesFolder);
    for (const file of contents.files)
      await storage.put(
        file.storageKey,
        await unsealToMemory(path.join(folder, file.part), key, partName(about.id, file.part)),
      );
    const seconds = (Date.now() - started) / 1000;

    const picture = await pictureWith(client);
    let filesSame = 0;
    for (const file of contents.files) {
      const body = await storage.get(file.storageKey);
      if (body && sha256(body) === file.sha256) filesSame += 1;
    }
    return {
      about,
      seconds,
      picture,
      sameRecords: JSON.stringify(picture) === JSON.stringify(contents.picture),
      sameFiles: filesSame === contents.files.length,
    };
  } finally {
    await client.end();
  }
}

/** Finished backups of one environment, newest first. */
export async function listBackups(directory: string, environment: string): Promise<About[]> {
  const names = await readdir(directory).catch(() => []);
  const found: About[] = [];
  for (const name of names)
    if (idPattern.test(name) && name.startsWith(`icf-${environment}-`))
      found.push(
        ...(await readAbout(path.join(directory, name)).then(
          (one) => [one],
          () => [],
        )),
      );
  return found.sort((one, other) => (one.takenAt < other.takenAt ? 1 : -1));
}

/** However old they are, this many whole backups always stay. */
export const alwaysKept = 3;

/** Removes backups that are older than ICF Nigeria agreed. Without a number of days nothing is ever removed (D20, D21). */
export async function removeOldBackups(
  directory: string,
  environment: string,
  keepDays: number | undefined,
  now = Date.now(),
): Promise<string[]> {
  if (!keepDays) return [];
  const all = await listBackups(directory, environment);
  const safe = new Set(
    all
      .filter((one) => !one.missing)
      .slice(0, alwaysKept)
      .map((one) => one.id),
  );
  // While fewer whole ones exist, nothing goes.
  if (safe.size < alwaysKept) return [];
  const old = all.filter(
    (one) => !safe.has(one.id) && now - Date.parse(one.takenAt) > keepDays * 86_400_000,
  );
  for (const one of old) await rm(path.join(directory, one.id), { recursive: true });
  return old.map((one) => one.id);
}
