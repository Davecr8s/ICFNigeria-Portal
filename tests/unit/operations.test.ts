import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseEnv, parseOperations } from '@/platform/config/env';
import { decideAlerts, writeAlert, type Open } from '../../scripts/alerts';
import { statusFile } from '../../scripts/backup-status';
import {
  alertRules,
  checkBackups,
  checkErrors,
  checkPortal,
  daysLeft,
  isAlmostFull,
  type AlertKey,
} from '../../scripts/checks';
import { checkMigrations, fingerprintOf, risksOf } from '../../scripts/migration-risks';
import { reasonsAgainst, type ReleaseFacts } from '../../scripts/release-rules';
import { secretsIn } from '../../scripts/secret-shapes';

const folder = mkdtempSync(path.join(tmpdir(), 'icf-operations-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const namesIn = (file: string) =>
  [...readFileSync(file, 'utf8').matchAll(/^([A-Z_]+)=(.*)$/gm)].map(
    (match) => [match[1]!, match[2]!] as const,
  );
const example = namesIn('.env.example');
/** What a person would fill in for a first start. Invented. */
const filled = (environment: 'staging' | 'production') => ({
  ...Object.fromEntries(namesIn(`deploy/${environment}.env.example`)),
  APP_URL: 'https://portal.invalid',
  DATABASE_URL: 'postgresql://app:pw@db.invalid/icf?sslmode=verify-full',
  AUTH_SECRET: 'b7'.repeat(32),
  TRUSTED_PROXIES: '10.0.0.0/8',
  ...(environment === 'staging' && { SITE_PASSWORD: 'invented-words-1234' }),
});

describe('the settings of a server', () => {
  it.each(['staging', 'production'] as const)('names every setting for %s', (environment) => {
    const names = namesIn(`deploy/${environment}.env.example`);
    expect(names.map(([name]) => name).sort()).toEqual(example.map(([name]) => name).sort());
    expect(Object.fromEntries(names).APP_ENV).toBe(environment);
  });

  it.each(['staging', 'production'] as const)(
    'holds no secret for %s, and starts only when filled in, with every part closed',
    (environment) => {
      const empty = Object.fromEntries(namesIn(`deploy/${environment}.env.example`));
      for (const name of Object.keys(empty))
        if (/SECRET|KEY$|DATABASE|_URL$|EMAIL|PASSWORD/.test(name) && !name.endsWith('_MODE'))
          expect(empty[name], name).toBe('');
      expect(() => parseEnv(empty)).toThrow(/AUTH_SECRET/);
      const env = parseEnv(filled(environment));
      for (const [name, value] of Object.entries(env))
        if (name.endsWith('_MODE')) expect(value, name).toMatch(/^(closed|disabled)$/);
    },
  );

  // The switches come from the local template, so a new one is tried here without being added.
  const switches = example.filter(([name, value]) => name.endsWith('_MODE') && value);
  it('knows every switch', () => expect(switches.length).toBeGreaterThanOrEqual(22));
  it.each(switches)('refuses %s=%s in production', (name, value) => {
    // What it needs is open too, so that the refusal is about this switch and not about its neighbour.
    const all = { ...Object.fromEntries(switches), ...filled('production') };
    const open = { ...all, ...Object.fromEntries(switches), PRIVACY_URL: '' };
    expect(() => parseEnv(filled('production'))).not.toThrow();
    let problems = '';
    try {
      parseEnv(open);
    } catch (error) {
      problems = (error as Error).message;
    }
    if (name === 'APPLICATIONS_MODE') expect(problems).toContain('before applications can open');
    // An import is refused because its file could be neither kept nor scanned.
    else if (name === 'IMPORTS_MODE')
      expect(() => parseEnv({ ...filled('production'), IMPORTS_MODE: value })).toThrow(
        /before imports open/,
      );
    else expect(problems).toContain(`- ${name}: `);
  });

  it('refuses the invented address and the practice key on a server', () => {
    for (const environment of ['staging', 'production'] as const)
      expect(() =>
        parseEnv({ ...filled(environment), MEMBERSHIP_ALERT_EMAIL: 'membership@example.test' }),
      ).toThrow(/MEMBERSHIP_ALERT_EMAIL/);
    const paying = {
      PAYMENTS_WEBHOOK_SECRET: 'whsec_invented_0123456789',
      PAYSTACK_SECRET_KEY: 'sk_test_x',
    };
    expect(() => parseEnv({ ...filled('production'), ...paying, PAYMENTS_MODE: 'live' })).toThrow(
      /PAYSTACK_SECRET_KEY/,
    );
    expect(() =>
      parseEnv({
        ...filled('staging'),
        ...paying,
        PAYSTACK_SECRET_KEY: 'sk_live_x',
        PAYMENTS_MODE: 'test',
      }),
    ).toThrow(/PAYSTACK_SECRET_KEY/);
  });
});

describe('the files for a server', () => {
  const text = (name: string) => readFileSync(`deploy/server/${name}`, 'utf8');
  const units = readdirSync('deploy/server').filter((name) => name.endsWith('.service'));
  const [portal, worker] = [text('icf-portal.service'), text('icf-worker.service')];

  it('let visitors reach the portal only through the server in front', () => {
    expect(portal).toContain('next start -H 127.0.0.1 -p 3000');
    expect(text('Caddyfile')).toContain('reverse_proxy 127.0.0.1:3000');
  });
  it('keep addresses, sign-ins and links out of the log', () => {
    for (const line of [
      'request>uri regexp \\?.* ""',
      'request>headers delete',
      'resp_headers delete',
    ])
      expect(text('Caddyfile')).toContain(line);
  });
  it('give the key and the login of the owner to the backup only', () => {
    for (const name of units)
      expect(text(name).includes('commands.env'), name).toBe(name === 'icf-backup.service');
  });
  it('start only what a build makes, never as the administrator, and again after a fault', () => {
    const built = readFileSync('scripts/build-server.mjs', 'utf8');
    expect(units).toHaveLength(4);
    for (const name of units) {
      expect(text(name)).toMatch(/^User=icf$/m);
      const [, program] = /dist\/([\w-]+)\.mjs/.exec(text(name)) ?? [];
      if (program)
        expect(built).toContain(
          `scripts/${program}.ts`.replace('scripts/worker', 'src/worker/index'),
        );
    }
    for (const unit of [portal, worker]) expect(unit).toContain('Restart=always');
  });
  it('back up every night and look every five minutes', () => {
    expect(text('icf-backup.timer')).toContain('OnCalendar=*-*-* 01:30:00 UTC');
    expect(text('icf-monitor.timer')).toContain('OnCalendar=*:0/5');
  });
});

describe('settings of the backup and the monitor', () => {
  const base = { APP_ENV: 'staging', APP_URL: 'https://portal.invalid' };
  it('takes empty ones as not decided', () => {
    expect(
      parseOperations({ ...base, BACKUP_KEY: '', BACKUP_KEEP_DAYS: '', ALERT_EMAIL: '' }),
    ).toMatchObject({ BACKUP_KEY: undefined, BACKUP_KEEP_DAYS: undefined, ALERT_EMAIL: undefined });
  });
  it.each([
    ['BACKUP_KEY', 'short'],
    ['BACKUP_KEY', 'a'.repeat(64)],
    ['BACKUP_KEEP_DAYS', '0'],
    ['BACKUP_KEEP_DAYS', '6'],
    ['BACKUP_KEEP_DAYS', '-30'],
    ['BACKUP_KEEP_DAYS', '3.5'],
    ['ALERT_EMAIL', 'nobody'],
  ])('refuses %s=%s without repeating it', (name, value) => {
    const attempt = () => parseOperations({ ...base, [name]: value });
    expect(attempt).toThrow(name);
    try {
      attempt();
    } catch (error) {
      if (value.length > 3) expect((error as Error).message).not.toContain(value);
    }
  });
});

describe('changes to the database', () => {
  it.each([
    ['DROP TABLE "member";', 'removes a table'],
    ['ALTER TABLE "member" DROP COLUMN "phone";', 'removes a column'],
    ['DELETE FROM payment;', 'deletes rows'],
    ['TRUNCATE receipt;', 'empties a table'],
    ['UPDATE "member" m SET "full_name" = null;', 'changes rows'],
    ['ALTER TABLE a ALTER COLUMN b SET DATA TYPE integer;', 'changes the type'],
    ['ALTER TABLE a ALTER COLUMN "b" SET NOT NULL;', 'required'],
    ['ALTER TABLE a RENAME COLUMN b TO c;', 'renames'],
    ['ALTER TABLE a DROP CONSTRAINT "b";', 'removes a rule'],
    ['DROP TRIGGER guard ON a;', 'removes a rule'],
    ['ALTER TABLE a DISABLE TRIGGER ALL;', 'switches rules off'],
    ['ALTER TABLE a ADD COLUMN "b" text NOT NULL;', 'adds a required column'],
    ['DO $$ BEGIN DELETE FROM payment; END $$;', 'deletes rows'],
  ])('notices %s', (text, words) => expect(risksOf(text).join()).toContain(words));

  it.each([
    'CREATE TABLE a (b text NOT NULL);',
    `ALTER TABLE a ADD COLUMN "b" text DEFAULT 'c' NOT NULL;`,
    'ALTER TABLE a DROP CONSTRAINT "b"; ALTER TABLE a ADD CONSTRAINT "b" CHECK (c > 0);',
    'CREATE TRIGGER t BEFORE UPDATE OR DELETE ON a FOR EACH ROW EXECUTE FUNCTION f();',
    'CREATE TRIGGER t BEFORE TRUNCATE ON a EXECUTE FUNCTION f();',
    'CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN DELETE FROM a; END $$;',
    'ALTER TABLE a ADD FOREIGN KEY (b) REFERENCES c(d) ON DELETE restrict ON UPDATE no action;',
    '-- DROP TABLE a;',
  ])('lets %s pass', (text) => expect(risksOf(text)).toEqual([]));

  it('stops one that is new, risky, changed or gone, until a person has written why', () => {
    const text = 'DROP TABLE a;';
    const sha256 = fingerprintOf(text);
    const risks = risksOf(text);
    expect(checkMigrations({ a: text }, {})).toHaveLength(2);
    expect(checkMigrations({ a: text }, { a: { sha256 } })).toHaveLength(1);
    expect(checkMigrations({ a: text }, { a: { sha256, risks, why: ' ' } })).toHaveLength(1);
    expect(checkMigrations({ a: text }, { a: { sha256, risks, why: 'Empty.' } })).toEqual([]);
    expect(
      checkMigrations({ a: `${text} ` }, { a: { sha256, risks, why: 'Empty.' } }),
    ).toHaveLength(1);
    expect(checkMigrations({}, { a: { sha256 } })).toHaveLength(1);
    // The same file on Windows and Linux.
    expect(fingerprintOf('a\r\nb')).toBe(fingerprintOf('a\nb'));
  });

  it('finds every migration of the project recorded', () => {
    const files = Object.fromEntries(
      readdirSync('db/migrations')
        .filter((name) => name.endsWith('.sql'))
        .map((name) => [name, readFileSync(`db/migrations/${name}`, 'utf8')]),
    );
    expect(
      checkMigrations(files, JSON.parse(readFileSync('db/reviewed-migrations.json', 'utf8'))),
    ).toEqual([]);
  });
});

describe('the search for secrets', () => {
  const long = 'Zk3'.repeat(12);
  it.each([
    ['src/a.ts', `const key = 'sk_${'live'}_${long}'`],
    ['src/a.ts', `-----BEGIN ${'PRIVATE'} KEY-----`],
    ['src/a.ts', `'postgresql://${'app'}:${long}@db.host.ng/icf'`],
    ['.env.example', `AUTH_${'SECRET'}=${long}`],
    ['docs/a.md', `write to ${'ada'}@${'gmail'}.com`],
  ])('finds one in %s and does not repeat it', (file, line) => {
    const all = secretsIn(file, `first\n${line}`);
    const found = all.join('\n');
    expect(found).toMatch(new RegExp(`^${file.replaceAll('.', '\\.')}:2: `));
    expect(found).not.toContain(long);
    expect(found).not.toContain('gmail');
  });
  it('lets invented ones pass', () => {
    for (const line of ['ada@example.test', 'postgresql://icf_app:change-me@localhost/a', 'KEY='])
      expect(secretsIn('.env.example', line)).toEqual([]);
  });
  it('lets only the published address of ICF Nigeria pass, and nobody else there', () => {
    const at = (name: string) => secretsIn('a.ts', `${name}@${'icfnigeria.org'}`);
    expect(at('info')).toEqual([]);
    for (const name of ['president', 'xinfo', 'a.info', 'info+a']) expect(at(name)).toHaveLength(1);
    expect(secretsIn('a.ts', `info@${'icfnigeria.org.ng'}`)).toHaveLength(1);
  });
});

describe('a release', () => {
  const commit = 'a1'.repeat(20);
  const good: ReleaseFacts = {
    environment: 'production',
    commit,
    approvedCommit: commit,
    approvedBy: 'The Board',
    uncommitted: 0,
    migrationProblems: 0,
    hasRecords: true,
    backupHours: 0.5,
    readiness: 'Go',
  };
  it('has nothing against it only when everything is there', () => {
    expect(reasonsAgainst(good)).toEqual([]);
    expect(reasonsAgainst({ ...good, hasRecords: false, backupHours: undefined })).toEqual([]);
  });
  it.each([
    { approvedBy: ' ' },
    { approvedCommit: undefined },
    { approvedCommit: 'b1'.repeat(20) },
    { approvedCommit: commit.slice(0, 7) },
    { uncommitted: 1 },
    { migrationProblems: 1 },
    { backupHours: undefined },
    { backupHours: 2.1 },
    { backupHours: -1 },
    { backupHours: Number.NaN },
    { readiness: 'No-go' as const },
  ])('is stopped by %o', (change) =>
    expect(reasonsAgainst({ ...good, ...change })).toHaveLength(1),
  );
  it('needs no go/no-go for staging, but the same approval and backup', () => {
    const staging = { ...good, environment: 'staging', readiness: 'No-go' } as const;
    expect(reasonsAgainst(staging)).toEqual([]);
    expect(reasonsAgainst({ ...staging, approvedBy: undefined })).toHaveLength(1);
  });
  it('is never started by a program: CI holds no deployment and no secret', () => {
    for (const file of readdirSync('.github/workflows')) {
      const text = readFileSync(`.github/workflows/${file}`, 'utf8');
      expect(text).not.toMatch(/secrets\.|deploy|ssh |rsync|environment:/i);
      expect(text).toMatch(/permissions:\n {2}contents: read/);
    }
  });
});

describe('alerts', () => {
  const at = (hours: number) => new Date(Date.UTC(2026, 11, 26) + hours * 3_600_000);
  it('tells once, again while it lasts, and once when it is over', () => {
    let open: Open = {};
    const told: string[] = [];
    const look = (hours: number, found: Partial<Record<AlertKey, number>>) => {
      const { next, tell } = decideAlerts(open, found, at(hours));
      open = next;
      told.push(...tell.map((one) => `${hours} ${one.kind} ${one.key}`));
    };
    look(0, { 'worker.silent': 1, 'jobs.failed': 2 });
    look(0.1, { 'worker.silent': 1, 'jobs.failed': 3 });
    look(4, { 'worker.silent': 1, 'jobs.failed': 3 });
    look(5, { 'jobs.failed': 3 });
    look(6, { 'jobs.failed': 3 });
    look(24, { 'jobs.failed': 3 });
    look(25, {});
    look(26, {});
    expect(told).toEqual([
      '0 new worker.silent',
      '0 new jobs.failed',
      '4 still worker.silent',
      '5 over worker.silent',
      '24 still jobs.failed',
      '25 over jobs.failed',
    ]);
  });
  it('says nothing is over when it could not look', () => {
    const open: Open = {
      'jobs.failed': { since: at(0).toISOString(), toldAt: at(0).toISOString(), count: 1 },
    };
    const { next, tell } = decideAlerts(open, { 'database.silent': 1 }, at(1), ['jobs.failed']);
    expect(next['jobs.failed']).toEqual(open['jobs.failed']);
    expect(tell.map((one) => one.key)).toEqual(['database.silent']);
  });
  it('says for each what to do first, who does it and where it is written', () => {
    for (const key of Object.keys(alertRules) as AlertKey[]) {
      const rule = alertRules[key];
      const { subject, text } = writeAlert('staging', {
        kind: 'new',
        key,
        count: 3,
        since: at(0).toISOString(),
      });
      expect(subject).toBe(
        `[staging] ${rule.level === 'urgent' ? 'URGENT' : 'Soon'}: ${rule.title}`,
      );
      expect(text).toContain(`How many: 3\nFirst: ${rule.first}.\nWho: ${rule.who}\n`);
      const [file, heading] = rule.guide.split(', ');
      const guide = readFileSync(`docs/runbooks/${file}`, 'utf8');
      if (heading) expect(guide, rule.guide).toContain(`## ${heading.replaceAll('"', '')}`);
    }
  });

  it('asks the portal twice before it says that it is silent', async () => {
    const answers = [0, 200];
    const get = async () => {
      const status = answers.shift()!;
      if (!status) throw new Error('refused');
      return { status };
    };
    expect(await checkPortal('http://portal.invalid', get, 0)).toEqual({});
    const failing = async () => ({ status: 500 });
    expect(await checkPortal('http://portal.invalid', failing, 0)).toEqual({ 'portal.silent': 1 });
    // The database is told about by its own check.
    expect(await checkPortal('http://portal.invalid', async () => ({ status: 503 }), 0)).toEqual(
      {},
    );
  });

  it('notices a backup that is old, failed, missing or unreadable', () => {
    const settings = parseOperations({
      APP_ENV: 'staging',
      APP_URL: 'https://portal.invalid',
      BACKUP_DIR: folder,
    });
    const file = statusFile(folder, 'staging');
    const now = +at(0);
    const write = (status: object) => writeFileSync(file, JSON.stringify(status));
    expect(checkBackups(settings, now)).toEqual({ 'backup.old': 1 });
    write({ goodAt: at(-25).toISOString(), problem: null });
    expect(checkBackups(settings, now)).toEqual({});
    write({ goodAt: at(-27).toISOString(), problem: null });
    expect(checkBackups(settings, now)).toEqual({ 'backup.old': 1 });
    write({ goodAt: at(-1).toISOString(), problem: 'failed' });
    expect(checkBackups(settings, now)).toEqual({ 'backup.failed': 1 });
    write({ goodAt: 'yesterday' });
    expect(checkBackups(settings, now)).toEqual({ 'backup.old': 1 });
    writeFileSync(file, '{');
    expect(checkBackups(settings, now)).toEqual({ 'backup.old': 1 });
    // A server without any backup is not silent about it. A developer's computer is.
    expect(checkBackups({ ...settings, BACKUP_DIR: undefined }, now)).toEqual({ 'backup.old': 1 });
    expect(
      checkBackups({ ...settings, BACKUP_DIR: undefined, APP_ENV: 'development' }, now),
    ).toEqual({});
  });

  it('counts errors since the last look, also after the log began again', () => {
    const log = path.join(folder, 'portal.txt');
    const line = '{"level":50,"msg":"a database query failed"}\n';
    writeFileSync(log, line.repeat(4));
    const first = checkErrors(log, 0);
    expect(first).toEqual({ found: { 'errors.many': 0 }, to: line.length * 4 });
    writeFileSync(log, line.repeat(10));
    expect(checkErrors(log, first.to).found).toEqual({ 'errors.many': 6 });
    writeFileSync(log, line.repeat(5));
    expect(checkErrors(log, line.length * 10).found).toEqual({ 'errors.many': 5 });
    // What Next.js writes by itself, with its trace. One error, whatever its length.
    writeFileSync(
      log,
      `${line}⨯ Error: a database query failed\n  code: 55000\n    at a (b.js:1:1)\n`.repeat(3),
    );
    expect(checkErrors(log, 0).found).toEqual({ 'errors.many': 6 });
    expect(checkErrors(undefined, 9)).toEqual({ found: {}, to: 0 });
  });

  it('calls a disk almost full only when little is left as well', () => {
    const disk = (gigabytes: number, free: number) =>
      isAlmostFull({ blocks: gigabytes, bavail: free, bsize: 1024 ** 3 });
    expect([disk(100, 15), disk(100, 25), disk(9_000, 1_000), disk(9_000, 40), disk(0, 0)]).toEqual(
      [true, false, false, true, false],
    );
  });

  it('counts the days of a certificate', () => {
    expect(daysLeft('Jan 10 00:00:00 2027 GMT', +at(0))).toBe(15);
    expect(daysLeft('Dec 25 00:00:00 2026 GMT', +at(0))).toBe(-1);
  });
});
