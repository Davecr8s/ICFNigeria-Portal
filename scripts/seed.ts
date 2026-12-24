/** Creates one invented account per role and sample records. Refuses staging and production. */
import { randomBytes } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { getEnv } from '../src/platform/config/env';
import { getDatabase } from '../src/platform/database/client';
import { loadEnvFile } from './load-env';
import { assertSampleDataAllowed, createSampleAccounts, createSampleRecords } from './sample-data';

loadEnvFile('.env.local');
assertSampleDataAllowed(getEnv().APP_ENV);

const password = process.env.SEED_PASSWORD || randomBytes(12).toString('base64url');
const db = getDatabase();
try {
  const created = await createSampleAccounts(db, await hashPassword(password));
  console.log(
    created
      ? `Created ${created} synthetic accounts (<role>@example.test). Password: ${password}`
      : 'Synthetic accounts already exist. Nothing was changed.',
  );
  console.log(
    (await createSampleRecords(db))
      ? 'Created the sample records.'
      : 'Sample records already exist. Nothing was changed.',
  );
} finally {
  await db.$client.end();
}
