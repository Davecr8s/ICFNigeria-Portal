import { Client } from 'pg';

/** Erases every table in a local development or test database. Refuses anything else. */
export async function emptyLocalDatabase(ownerUrl: string): Promise<void> {
  const { hostname, pathname } = new URL(ownerUrl);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname) || !/_(dev|test)$/.test(pathname))
    throw new Error('Only a local database whose name ends in _dev or _test can be erased');

  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query(`
      drop schema if exists pgboss cascade;
      drop schema if exists drizzle cascade;
      drop schema if exists public cascade;
      create schema public;
    `);
  } finally {
    await client.end();
  }
}
