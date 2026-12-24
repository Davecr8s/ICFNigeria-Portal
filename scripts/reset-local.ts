import { loadEnvFile, required } from './load-env';
import { migrateDatabase } from './migrate-database';
import { emptyLocalDatabase } from './reset-database';

loadEnvFile('.env.local');
if (process.env.APP_ENV !== 'development') throw new Error('Only for development');
if (!process.argv.includes('--yes')) {
  console.error(
    'This erases the local development database. To continue: npm run db:reset -- --yes',
  );
  process.exit(1);
}
await emptyLocalDatabase(required('DATABASE_MIGRATION_URL'));
await migrateDatabase(required('DATABASE_MIGRATION_URL'), required('DATABASE_URL'));
console.log('Development database is empty. Next: npm run db:seed');
