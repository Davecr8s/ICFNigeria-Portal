/** Starts PostgreSQL's own programs. The password goes through the environment, never through the command line. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const program = (name: string) => {
  const usual = 'C:/Program Files/PostgreSQL/17/bin';
  const folder = process.env.PG_BIN ?? (existsSync(usual) ? usual : '');
  const file = process.platform === 'win32' ? `${name}.exe` : name;
  return folder ? path.join(folder, file) : file;
};

export function startPostgres(tool: 'pg_dump' | 'pg_restore', address: string, args: string[]) {
  const url = new URL(address);
  const mode = url.searchParams.get('sslmode');
  const child = spawn(
    program(tool),
    [
      ...['-h', url.hostname.replace(/^\[|\]$/g, ''), '-p', url.port || '5432'],
      ...['-U', decodeURIComponent(url.username), '-d', decodeURIComponent(url.pathname.slice(1))],
      ...['--no-password', ...args],
    ],
    {
      env: {
        ...process.env,
        PGPASSWORD: decodeURIComponent(url.password),
        // The same check of the server's certificate as the portal itself makes.
        ...(mode && { PGSSLMODE: mode, PGSSLROOTCERT: process.env.PGSSLROOTCERT ?? 'system' }),
      },
      stdio: ['pipe', 'pipe', 'inherit'],
    },
  );
  const ended = once(child, 'close').then(([code]) => {
    if (code) throw new Error(`${tool} stopped with code ${code}`);
  });
  return { child, ended };
}

/** Runs one to its end, with an optional input. */
export async function runPostgres(
  tool: 'pg_dump' | 'pg_restore',
  address: string,
  args: string[],
  input?: Readable,
) {
  const { child, ended } = startPostgres(tool, address, args);
  child.stdout.resume();
  const fed = input ? pipeline(input, child.stdin) : Promise.resolve(child.stdin.end());
  // The program's own failure explains more than the broken pipe that follows it.
  const [end, feed] = await Promise.allSettled([ended, fed]);
  if (end.status === 'rejected') throw end.reason;
  if (feed.status === 'rejected') throw feed.reason;
}
