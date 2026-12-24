import { execSync } from 'node:child_process';
import { required } from '../../scripts/load-env';
import { migrateDatabase } from '../../scripts/migrate-database';

export default async function setup() {
  if (!new URL(required('DATABASE_URL')).pathname.endsWith('_test'))
    throw new Error('Browser tests must use a database whose name ends in _test');
  await migrateDatabase(required('DATABASE_MIGRATION_URL'), required('DATABASE_URL'));
  execSync('npx tsx scripts/seed.ts', { stdio: 'inherit' });
}
