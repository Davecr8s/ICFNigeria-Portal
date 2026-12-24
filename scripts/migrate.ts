import { loadEnvFile, required } from './load-env';
import { migrateDatabase } from './migrate-database';

loadEnvFile('.env.local');
await migrateDatabase(required('DATABASE_MIGRATION_URL'), required('DATABASE_URL'));
console.log('Database is up to date.');
