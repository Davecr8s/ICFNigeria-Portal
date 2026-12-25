/**
 * One-time local setup: creates the database roles, the development and test
 * databases, and the settings files. Never overwrites an existing settings file.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Client, escapeIdentifier, escapeLiteral } from 'pg';
import { loadEnvFile, required } from './load-env';

const files = { development: '.env.local', test: '.env.test.local' } as const;
const existing = Object.values(files).filter((file) => existsSync(file));
if (existing.length > 0) {
  console.error(`Already set up: ${existing.join(', ')} exists. Nothing was changed.`);
  process.exit(1);
}

loadEnvFile('.env.admin.local');
const adminUrl = new URL(required('POSTGRES_ADMIN_URL'));
if (!['localhost', '127.0.0.1', '[::1]'].includes(adminUrl.hostname)) {
  throw new Error('This script only runs against a database on this computer');
}

const secret = () => randomBytes(32).toString('hex');
const passwords = { icf_owner: secret(), icf_app: secret() };
const template = readFileSync('.env.example', 'utf8');

const admin = new Client({ connectionString: adminUrl.href });
await admin.connect();
try {
  for (const [role, password] of Object.entries(passwords)) {
    const { rowCount } = await admin.query('select 1 from pg_roles where rolname = $1', [role]);
    const verb = rowCount ? 'alter' : 'create';
    await admin.query(
      `${verb} role ${escapeIdentifier(role)} login password ${escapeLiteral(password)}`,
    );
  }
  for (const [environment, file] of Object.entries(files)) {
    const name = environment === 'test' ? 'icf_test' : 'icf_dev';
    const { rowCount } = await admin.query('select 1 from pg_database where datname = $1', [name]);
    if (!rowCount) await admin.query(`create database ${name} owner icf_owner`);
    await admin.query(`revoke all on database ${name} from public`);
    await admin.query(`grant connect on database ${name} to icf_app`);

    const url = (role: keyof typeof passwords) =>
      `postgresql://${role}:${passwords[role]}@localhost:${adminUrl.port || 5432}/${name}`;
    const values: Record<string, string> = {
      APP_ENV: environment,
      APP_URL: environment === 'test' ? 'http://localhost:3210' : 'http://localhost:3000',
      DATABASE_URL: url('icf_app'),
      DATABASE_MIGRATION_URL: url('icf_owner'),
      AUTH_SECRET: secret(),
      PAYMENTS_WEBHOOK_SECRET: `whsec_${secret()}`,
    };
    const content = template.replace(/^([A-Z_]+)=.*$/gm, (line, key: string) =>
      key in values ? `${key}=${values[key]}` : line,
    );
    writeFileSync(file, content, { flag: 'wx', mode: 0o600 });
    console.log(`Created database ${name} and ${file}`);
  }
} finally {
  await admin.end();
}
