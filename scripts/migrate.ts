import { loadEnvFile, required } from './load-env';
import { assertNoTestIdentities } from '../src/platform/auth/test-identity';
import { getEnv } from '../src/platform/config/env';
import { getDatabase } from '../src/platform/database/client';
import { migrateDatabase } from './migrate-database';

loadEnvFile('.env.local');
await migrateDatabase(required('DATABASE_MIGRATION_URL'), required('DATABASE_URL'));
const db = getDatabase();
try {
  await assertNoTestIdentities(db, getEnv().APP_ENV);
} finally {
  await db.$client.end();
}
console.log('Database is up to date.');
