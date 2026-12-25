import { inspect } from 'node:util';

type Loose = { code?: unknown; digest?: unknown; cause?: unknown };

/**
 * What may be written about an error. A database error repeats the values of its query, such as an email address, so
 * only its code is kept. The lines that say where it happened hold file names and nothing else.
 */
export function describeError(error: Error): string {
  let code = '';
  let fromDatabase = false;
  let at: unknown = error;
  for (let depth = 0; at instanceof Error && depth < 5; depth += 1) {
    fromDatabase ||= 'query' in at || 'severity' in at;
    const own = (at as Loose).code;
    if (typeof own === 'string' && /^[\w-]{1,40}$/.test(own)) code = own;
    at = (at as Loose).cause;
  }
  const { digest } = error as Loose;
  const where = (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
  return [
    `${error.name}: ${fromDatabase ? 'a database query failed' : error.message}`,
    ...(code ? [`  code: ${code}`] : []),
    ...(typeof digest === 'string' ? [`  reference: ${digest}`] : []),
    ...where,
  ].join('\n');
}

/** An error can also hide inside something else that is written. */
const describe = (value: unknown) =>
  value instanceof Error
    ? describeError(value)
    : typeof value === 'object' && value !== null
      ? inspect(value, { depth: 0 })
      : value;

/** The framework writes errors nobody caught straight to the console. This keeps personal data out of them. */
export function keepConsoleSafe(target: Pick<Console, 'error' | 'warn'> = console) {
  for (const level of ['error', 'warn'] as const) {
    const write = target[level].bind(target);
    target[level] = (...values: unknown[]) => write(...values.map(describe));
  }
}
