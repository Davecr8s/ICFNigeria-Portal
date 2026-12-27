/** Runs a built portal and worker for a rehearsal, and visits them like a browser. */
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { totp } from '../tests/totp';

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
type Browser = (address: string, body?: object) => Promise<{ status: number; text: string }>;

export function createStage(options: {
  root: string;
  /** The files of the portal are kept under the current folder, so each program starts in this one. */
  folder: string;
  port: string;
  appAt: (database: string) => string;
  password?: string;
  /** What a real browser would send as its own address, and what it adds to each request. */
  origin?: string;
  headers?: Record<string, string>;
}) {
  const { root, folder, port, appAt } = options;
  const site = `http://localhost:${port}`;
  const { password = `invented-${randomUUID()}` } = options;
  const running = new Set<ChildProcess>();
  let written = '';

  function start(
    args: string[],
    database: string,
    cwd = folder,
    more: Record<string, string> = {},
  ) {
    const child = spawn(process.execPath, args, {
      cwd,
      env: { ...process.env, DATABASE_URL: appAt(database), NODE_ENV: 'production', ...more },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (part: Buffer) => (written += part.toString()));
    running.add(child);
    child.once('exit', () => running.delete(child));
    return child;
  }
  async function end(child: ChildProcess) {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const gone = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGKILL');
    await gone;
  }
  const health = () =>
    fetch(`${site}/api/health`, { signal: AbortSignal.timeout(8_000) }).then(
      (answer) => answer.status,
      () => 0,
    );
  async function until(what: string, limit: number, done: () => Promise<boolean>) {
    const began = Date.now();
    while (!(await done())) {
      if (Date.now() - began > limit * 1000)
        throw new Error(`${what}: not within ${limit} seconds`);
      await pause(250);
    }
    return Number(((Date.now() - began) / 1000).toFixed(1));
  }

  /** One invented browser with its own cookies and its own network address. */
  function browser(number: number): Browser {
    const cookies = new Map<string, string>();
    return async (address, body) => {
      const answer = await fetch(`${site}${address}`, {
        method: body ? 'POST' : 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(30_000),
        headers: {
          origin: options.origin ?? site,
          cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
          'x-forwarded-for': `10.50.${Math.floor(number / 250)}.${(number % 250) + 1}`,
          ...(body && { 'content-type': 'application/json' }),
          ...options.headers,
        },
        body: body && JSON.stringify(body),
      });
      for (const line of answer.headers.getSetCookie()) {
        const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!;
        cookies.set(name!, value!);
      }
      return { status: answer.status, text: await answer.text() };
    };
  }
  async function signIn(number: number, email: string, staff = false) {
    const visit = browser(number);
    const { status } = await visit('/api/auth/sign-in/email', { email, password });
    if (status !== 200) throw new Error(`Sign-in answered ${status}`);
    if (staff) {
      const { text } = await visit('/api/auth/two-factor/enable', { password });
      await visit('/api/auth/two-factor/verify-totp', { code: totp(JSON.parse(text).totpURI) });
    }
    return visit;
  }

  return {
    site,
    password,
    start,
    startApp: (database: string, more?: Record<string, string>) =>
      start(
        [
          path.join(root, 'node_modules/next/dist/bin/next'),
          ...['start', path.relative(folder, root), '-p', port],
        ],
        database,
        folder,
        more,
      ),
    startWorker: (database: string, more?: Record<string, string>) =>
      start([path.join(root, 'dist/worker.mjs')], database, folder, more),
    end,
    endAll: async () => {
      for (const child of [...running]) await end(child);
    },
    health,
    healthy: async () => (await health()) === 200,
    until,
    browser,
    signIn,
    /** Everything that the programs wrote. It must hold no personal data, also when something fails. */
    written: () => written,
  };
}
