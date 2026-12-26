import { loadEnvFile, required } from './load-env';
import { assertNoTestIdentities, isDeployed } from '../src/platform/auth/test-identity';
import { getEnv, isPrivateConnection } from '../src/platform/config/env';
import { getDatabase } from '../src/platform/database/client';
import { migrateDatabase } from './migrate-database';

loadEnvFile('.env.local');
const { APP_ENV } = getEnv();
if (isDeployed(APP_ENV) && !isPrivateConnection(required('DATABASE_MIGRATION_URL')))
  throw new Error('DATABASE_MIGRATION_URL must use sslmode=verify-full when deployed');
await migrateDatabase(required('DATABASE_MIGRATION_URL'), required('DATABASE_URL'));
const db = getDatabase();
try {
  await assertNoTestIdentities(db, APP_ENV);
} finally {
  await db.$client.end();
}
console.log('Database is up to date.');
