import { Client } from 'pg';
import { loadEnvFile, required } from '../../scripts/load-env';
import { migrateDatabase } from '../../scripts/migrate-database';

/** Rebuilds the test database from empty, which also proves the migrations work. */
export default async function setup() {
  loadEnvFile('.env.test.local');
  const ownerUrl = required('DATABASE_MIGRATION_URL');
  const appUrl = required('DATABASE_URL');
  for (const url of [ownerUrl, appUrl]) {
    if (!new URL(url).pathname.endsWith('_test'))
      throw new Error('Integration tests erase their database, so its name must end in _test');
  }
  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  await client.query(`
    drop schema if exists pgboss cascade;
    drop schema if exists drizzle cascade;
    drop schema if exists public cascade;
    create schema public;
  `);
  await client.end();
  await migrateDatabase(ownerUrl, appUrl);
  await migrateDatabase(ownerUrl, appUrl); // a second run must be harmless
}
