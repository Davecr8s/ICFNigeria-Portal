/**
 * Shared by the rehearsals: databases with random names on this computer, a picture of their contents, and a report.
 * Only databases that were made here are dropped.
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { Client, escapeIdentifier } from 'pg';
import { loadEnvFile, required } from './load-env';

const program = (name: string) => {
  const usual = 'C:/Program Files/PostgreSQL/17/bin';
  const folder = process.env.PG_BIN ?? (existsSync(usual) ? usual : '');
  const file = process.platform === 'win32' ? `${name}.exe` : name;
  return folder ? path.join(folder, file) : file;
};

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
    /** A fingerprint of every row of every table, and of the rules that protect them. */
    async pictureOf(name: string) {
      const client = new Client({ connectionString: at(ownerUrl, name) });
      await client.connect();
      try {
        const { rows: tables } = await client.query<{ name: string }>(
          `select format('%I.%I', schemaname, tablename) as name from pg_tables
           where schemaname in ('public', 'drizzle', 'pgboss') order by 1`,
        );
        const hash = createHash('sha256');
        let count = 0;
        for (const table of tables) {
          const { rows } = await client.query<{ n: string; md5: string }>(
            `select count(*)::text as n, md5(coalesce(string_agg(t::text, E'\\n' order by t::text collate "C"), '')) as md5 from ${table.name} t`,
          );
          count += Number(rows[0]!.n);
          hash.update(`${table.name} ${rows[0]!.n} ${rows[0]!.md5}\n`);
        }
        const { rows: rules } = await client.query(`
          select pg_get_triggerdef(oid) as rule from pg_trigger where not tgisinternal
          union all select conrelid::regclass || ' ' || pg_get_constraintdef(oid) from pg_constraint where conrelid <> 0
          union all select format('%s %s %s', table_schema || '.' || table_name, grantee, privilege_type)
            from information_schema.role_table_grants where grantee = 'icf_app'`);
        // A restore writes the same rule with fewer brackets: ((a OR b) OR c) comes back as (a OR b OR c).
        // The brackets go first and the rules are sorted after that, or the same rules come in another order.
        const plain = rules.map((one) => String(one.rule).replace(/[()\s]/g, '')).sort();
        hash.update(JSON.stringify(plain));
        return { tables: tables.length, rows: count, rules: rules.length, sha: hash.digest('hex') };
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
