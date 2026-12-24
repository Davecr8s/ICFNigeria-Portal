import { loadEnvFile, required } from '../../scripts/load-env';
import { migrateDatabase } from '../../scripts/migrate-database';
import { emptyLocalDatabase } from '../../scripts/reset-database';

/** Rebuilds the test database from empty, which also proves the migrations work. */
export default async function setup() {
  loadEnvFile('.env.test.local');
  const ownerUrl = required('DATABASE_MIGRATION_URL');
  const appUrl = required('DATABASE_URL');
  for (const url of [ownerUrl, appUrl]) {
    if (!new URL(url).pathname.endsWith('_test'))
      throw new Error('Integration tests erase their database, so its name must end in _test');
  }
  await emptyLocalDatabase(ownerUrl);
  await migrateDatabase(ownerUrl, appUrl);
  await migrateDatabase(ownerUrl, appUrl); // a second run must be harmless
}
