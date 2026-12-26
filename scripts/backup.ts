/**
 * Encrypted backups. The host's own schedule runs the first one every night.
 *
 *   npm run backup                              makes one, opens it again to check it, and removes old ones
 *   npm run backup -- check <folder>            opens every part of one
 *   npm run backup -- restore <folder> <files>  restores into RESTORE_DATABASE_URL and a folder. Both must be empty
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { getEnv, isPrivateConnection, parseOperations } from '../src/platform/config/env';
import { createStorage, storageReady } from '../src/platform/storage/storage';
import {
  BackupError,
  checkBackup,
  createBackup,
  removeOldBackups,
  restoreBackup,
} from './backup-set';
import { statusFile, type BackupStatus } from './backup-status';
import { loadEnvFile, required } from './load-env';

loadEnvFile('.env.local');
const settings = parseOperations(process.env);
const [action = 'create', folder, filesFolder] = process.argv.slice(2);

function needed() {
  const { BACKUP_DIR: directory, BACKUP_KEY: key } = settings;
  if (!directory) throw new BackupError('BACKUP_DIR is not set');
  if (!key) throw new BackupError('BACKUP_KEY is not set');
  return { directory: path.resolve(directory), key: Buffer.from(key, 'hex') };
}

/** The monitor reads this, so that a night without a good backup is noticed. */
function note(directory: string, more: Partial<BackupStatus>) {
  mkdirSync(directory, { recursive: true });
  const file = statusFile(directory, settings.APP_ENV);
  let before: Partial<BackupStatus> = {};
  try {
    before = JSON.parse(readFileSync(file, 'utf8')) as BackupStatus;
  } catch {
    // The first backup.
  }
  writeFileSync(`${file}.new`, JSON.stringify({ ...before, ...more }, null, 2));
  renameSync(`${file}.new`, file);
}

async function create() {
  const { directory, key } = needed();
  const started = Date.now();
  note(directory, { triedAt: new Date(started).toISOString() });
  try {
    const ownerUrl = required('DATABASE_MIGRATION_URL');
    if (!isPrivateConnection(ownerUrl))
      throw new BackupError('DATABASE_MIGRATION_URL must use sslmode=verify-full');
    // Without a storage service the records still need their backup. Files that they name then count as missing.
    const env = getEnv();
    const storage = storageReady(env) ? createStorage(env) : null;
    const made = await createBackup({
      directory,
      environment: settings.APP_ENV,
      key,
      ownerUrl,
      storage,
    });
    await checkBackup(made.folder, key);
    const { id, files, missing, bytes, takenAt } = made.about;
    if (missing) {
      note(directory, { problem: 'files_missing' });
      throw new BackupError(
        `${id} was kept, but ${missing} files were missing or changed${storage ? '' : ': no storage service is connected'}`,
      );
    }
    const seconds = Math.round((Date.now() - started) / 100) / 10;
    note(directory, { goodAt: takenAt, id, bytes, seconds, problem: null });
    console.log(`${id}: ${files} files, ${bytes} bytes, made and checked in ${seconds} s`);
    if (!storage) console.log('No storage service is connected, and the records name no file');
    // Only after a good one.
    const gone = await removeOldBackups(directory, settings.APP_ENV, settings.BACKUP_KEEP_DAYS);
    console.log(
      settings.BACKUP_KEEP_DAYS
        ? `${gone.length} old backups removed`
        : 'Nothing is removed: no period was agreed (D20, D21)',
    );
  } catch (error) {
    if (!(error instanceof BackupError && /were missing or changed/.test(error.message)))
      note(directory, { problem: 'failed' });
    throw error;
  }
}

async function restore() {
  const { key } = needed();
  if (!folder || !filesFolder)
    throw new BackupError('Name the backup and an empty folder for files');
  const targetUrl = required('RESTORE_DATABASE_URL');
  if (!isPrivateConnection(targetUrl))
    throw new BackupError('RESTORE_DATABASE_URL must use sslmode=verify-full');
  const { about, seconds, sameRecords, sameFiles, picture } = await restoreBackup({
    folder: path.resolve(folder),
    key,
    targetUrl,
    filesFolder: path.resolve(filesFolder),
  });
  console.log(`${about.id}: ${picture.rows} records and ${about.files} files in ${seconds} s`);
  console.log(`Records and rules identical: ${sameRecords ? 'yes' : 'NO'}`);
  console.log(`Files identical: ${sameFiles ? 'yes' : 'NO'}`);
  if (!sameRecords || !sameFiles) process.exitCode = 1;
}

try {
  if (action === 'create') await create();
  else if (action === 'restore') await restore();
  else if (action === 'check' && folder) {
    const about = await checkBackup(path.resolve(folder), needed().key);
    console.log(`${about.id}: every part opens and is unchanged`);
  } else throw new BackupError('Use: backup [create | check <folder> | restore <folder> <files>]');
} catch (error) {
  // Our own words only: a database error can repeat an address or a value.
  const safe = error instanceof BackupError || /is not set|stopped with code/.test(`${error}`);
  console.error(
    safe
      ? (error as Error).message
      : `The ${action} failed: ${(error as { code?: string }).code ?? 'unexpected'}`,
  );
  process.exitCode = 1;
}
