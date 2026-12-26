/**
 * Shared by the rehearsals: databases with random names on this computer, a picture of their contents, and a report.
 * Only databases that were made here are dropped.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { Client, escapeIdentifier } from 'pg';
import { loadEnvFile, required } from './load-env';
import { pictureWith } from './picture';
import { program } from './postgres';

export function throwawayDatabases() {
  loadEnvFile('.env.admin.local');
  loadEnvFile('.env.test.local');
  const isLocal = (url: string) =>
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  const adminUrl = required('POSTGRES_ADMIN_URL');
  const ownerUrl = required('DATABASE_MIGRATION_URL');
  const appUrl = required('DATABASE_URL');
  if (process.env.APP_ENV !== 'test' || ![adminUrl, ownerUrl, appUrl].every(isLocal))
    throw new Error('A rehearsal runs only with test settings and databases on this computer');

  const run = randomBytes(4).toString('hex');
  const nameOf = (part: string) => `icf_rehearsal_${run}_${part}`;
  const at = (url: string, name: string) => {
    const target = new URL(url);
    target.pathname = `/${name}`;
    return target.href;
  };
  const created: string[] = [];
  const admin = new Client({ connectionString: adminUrl });

  return {
    admin,
    nameOf,
    ownerAt: (name: string) => at(ownerUrl, name),
    appAt: (name: string) => at(appUrl, name),
    async create(part: string) {
      const name = nameOf(part);
      await admin.query(`create database ${escapeIdentifier(name)} owner icf_owner`);
      created.push(name);
      await admin.query(`revoke all on database ${escapeIdentifier(name)} from public`);
      await admin.query(`grant connect on database ${escapeIdentifier(name)} to icf_app`);
      return name;
    },
    /** The password goes through the environment, never through the command line. */
    postgres(tool: 'pg_dump' | 'pg_restore', database: string, args: string[]) {
      const url = new URL(ownerUrl);
      execFileSync(
        program(tool),
        ['-h', url.hostname, '-p', url.port || '5432', '-U', url.username, '-d', database, ...args],
        {
          env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) },
          stdio: ['ignore', 'ignore', 'inherit'],
        },
      );
    },
    async pictureOf(name: string) {
      const client = new Client({ connectionString: at(ownerUrl, name) });
      await client.connect();
      try {
        return await pictureWith(client);
      } finally {
        await client.end();
      }
    },
    async dropAll() {
      for (const name of created)
        await admin.query(`drop database if exists ${escapeIdentifier(name)} with (force)`);
      await admin.end();
    },
  };
}

export function createReport() {
  const lines: string[] = [];
  const failures: string[] = [];
  const say = (text = '') => {
    lines.push(text);
    console.log(text);
  };
  return {
    lines,
    failures,
    say,
    expectSame(what: string, found: unknown, wanted: unknown) {
      const plain = (value: unknown) =>
        JSON.stringify(value, (_, one) => (typeof one === 'bigint' ? String(one) : one));
      const same = plain(found) === plain(wanted);
      if (!same) failures.push(`${what}: found ${plain(found)}, expected ${plain(wanted)}`);
      say(`- ${same ? 'Passed' : '**FAILED**'}: ${what}`);
    },
  };
}
