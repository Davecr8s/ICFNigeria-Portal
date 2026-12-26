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
  // The acceptance run made this database a moment ago, and several of these start together. Erasing them all at once
  // needs more locks than PostgreSQL has by default.
  if (!process.env.UAT_RUN) await emptyLocalDatabase(ownerUrl);
  await migrateDatabase(ownerUrl, appUrl);
  await migrateDatabase(ownerUrl, appUrl); // a second run must be harmless

  // Only possible while nobody holds either office, so it runs here. access.test.ts checks the result.
  const { setUpFirstOfficers } = await import('@/modules/governance');
  const { getDatabase } = await import('@/platform/database/client');
  const { stopSender } = await import('@/platform/jobs/client');
  await setUpFirstOfficers(getDatabase(), {
    president: { name: 'First President', email: 'first-president@example.test' },
    secretary: { name: 'First Secretary', email: 'first-secretary@example.test' },
    approval: 'SAMPLE minute 1',
  });
  await stopSender();
  await getDatabase().$client.end();
}
