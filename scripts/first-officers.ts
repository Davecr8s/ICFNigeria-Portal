/** Sets up the first President and Secretary. Asks for the details, so none end up in shell history. */
import { createInterface } from 'node:readline/promises';
import { AccessError, setUpFirstOfficers } from '../src/modules/governance';
import { getEnv } from '../src/platform/config/env';
import { getDatabase } from '../src/platform/database/client';
import { stopSender } from '../src/platform/jobs/client';
import { loadEnvFile } from './load-env';

loadEnvFile('.env.local');
const explain: Partial<Record<string, string>> = {
  already_held: 'A President or Secretary was already set up. Manage access inside the portal.',
  test_address: 'Test addresses cannot be used here.',
  invalid_input: 'Check the names and emails. The two people need different addresses.',
};

const terminal = createInterface({ input: process.stdin, output: process.stdout });
const db = getDatabase();
try {
  console.log(`Setting up the first officers in: ${getEnv().APP_ENV}`);
  const ask = (question: string) => terminal.question(`${question}: `);
  const input = {
    president: { name: await ask('President, full name'), email: await ask('President, email') },
    secretary: { name: await ask('Secretary, full name'), email: await ask('Secretary, email') },
    approval: await ask('Where the approval is recorded, such as a minute reference'),
  };
  if ((await ask('Type yes to continue')) !== 'yes') console.log('Nothing was changed.');
  else {
    await setUpFirstOfficers(db, input);
    console.log('Done. Each person will get an email link to choose a password.');
  }
} catch (error) {
  if (!(error instanceof AccessError)) throw error;
  console.error(explain[error.code] ?? error.code);
  process.exitCode = 1;
} finally {
  terminal.close();
  await stopSender();
  await db.$client.end();
}
