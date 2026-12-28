/**
 * Creates the super admin's account on this computer, or gives it a new password. Everything is asked for, so that no
 * address or password ends up in the code, in Git or in the history of the terminal.
 */
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { AccessError, setUpSuperAdmin } from '../src/modules/governance';
import { getEnv } from '../src/platform/config/env';
import { getDatabase } from '../src/platform/database/client';
import { stopSender } from '../src/platform/jobs/client';
import { loadEnvFile } from './load-env';

loadEnvFile('.env.local');
const explain: Partial<Record<string, string>> = {
  not_allowed: 'This command works only on a computer for development, never on a server.',
  invalid_input:
    'Nothing was changed. Check the name and the email address. The password needs 12 to 128 characters.',
};

// Without a real terminal the password could not be hidden.
if (!process.stdin.isTTY) throw new Error('Run this command yourself in a terminal window');

let hidden = false;
const screen = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const terminal = createInterface({ input: process.stdin, output: screen, terminal: true });
const ask = (question: string) => terminal.question(`${question}: `);
/** Nothing appears while the person types, not even stars. */
async function askHidden(question: string) {
  process.stdout.write(`${question}: `);
  hidden = true;
  const answer = await terminal.question('');
  hidden = false;
  process.stdout.write('\n');
  return answer;
}

const db = getDatabase();
try {
  const env = getEnv();
  console.log(`Setting up the super admin in: ${env.APP_ENV}`);
  const name = await ask('Full name');
  const email = await ask('Administrative username (your email address)');
  console.log('Choose a new password of at least 12 characters. It stays invisible as you type.');
  const password = await askHidden('Password');
  if (password !== (await askHidden('The same password again'))) {
    console.error('The two passwords are different. Nothing was changed.');
    process.exitCode = 1;
  } else {
    const result = await setUpSuperAdmin(db, { name, email, password });
    console.log(
      result === 'created'
        ? `Done. Sign in at ${env.APP_URL}/admin`
        : `Done. The new password works at ${env.APP_URL}/admin. Every browser was signed out.`,
    );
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
