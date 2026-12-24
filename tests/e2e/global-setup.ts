import { execSync, spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { required } from '../../scripts/load-env';
import { migrateDatabase } from '../../scripts/migrate-database';
import { emptyLocalDatabase } from '../../scripts/reset-database';

export default async function setup() {
  if (!new URL(required('DATABASE_URL')).pathname.endsWith('_test'))
    throw new Error('Browser tests must use a database whose name ends in _test');
  // Accounts left by other tests may have another password.
  await emptyLocalDatabase(required('DATABASE_MIGRATION_URL'));
  await migrateDatabase(required('DATABASE_MIGRATION_URL'), required('DATABASE_URL'));
  execSync('npx tsx scripts/seed.ts', { stdio: 'inherit' });

  // The built worker checks files and saves emails for these tests.
  await rm('.data/test', { recursive: true, force: true });
  const worker = spawn(process.execPath, ['dist/worker.mjs'], { stdio: 'ignore' });
  return () => void worker.kill();
}
