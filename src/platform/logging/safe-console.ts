import { inspect } from 'node:util';

type Loose = { code?: unknown; digest?: unknown; cause?: unknown };

/** Takes out what could be about a person or open something: logins, links, addresses and long numbers. */
const mask = (text: string) =>
  text
    .replace(/:\/\/[^\s/@]+@/g, '://[login]@')
    .replace(/\b(token|key|code|secret|password)=[^&\s]+/gi, '$1=[hidden]')
    .replace(/[^\s"'<>()@,;:=]+@[^\s"'<>()@,;:=]+\.[^\s"'<>()@,;:=]+/g, '[address]')
    .replace(/(?<![\w.:-])\+?\d(?:[ ()]{0,2}\d){8,}(?![\w.:-]*\w)/g, '[number]');

/** For our own log: the sort of error and its code. The message can repeat a value. */
export function briefError(error: Error): { err: string; code?: string } {
  const { code } = error as Loose;
  return typeof code === 'string' && /^[\w-]{1,40}$/.test(code)
    ? { err: error.name, code }
    : { err: error.name };
}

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
  const message = fromDatabase
    ? 'a database query failed'
    : // The language repeats the text that it could not read.
      error instanceof SyntaxError
      ? 'some text could not be read'
      : mask(error.message);
  const { digest } = error as Loose;
  const where = (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
  return [
    `${error.name}: ${message}`,
    ...(code ? [`  code: ${code}`] : []),
    ...(typeof digest === 'string' ? [`  reference: ${digest}`] : []),
    ...where,
  ].join('\n');
}

/** Words that describe a fault. Any other text in an object could be about a person. */
const plainNames = ['code', 'digest', 'type', 'level', 'method', 'status'];

/** An error can also hide inside something else that is written. */
function describe(value: unknown): unknown {
  if (value instanceof Error) return describeError(value);
  if (typeof value === 'string') return mask(value);
  if (typeof value !== 'object' || value === null) return value;
  const shown = Object.entries(value).map(([name, one]: [string, unknown]) => [
    name,
    typeof one === 'string' ? (plainNames.includes(name) ? mask(one) : '[text]') : one,
  ]);
  return inspect(Object.fromEntries(shown), { depth: 0 });
}

/** The framework writes errors nobody caught straight to the console. This keeps personal data out of them. */
export function keepConsoleSafe(
  target: Pick<Console, 'error' | 'warn'> & Partial<Pick<Console, 'log' | 'info'>> = console,
) {
  for (const level of ['error', 'warn', 'log', 'info'] as const) {
    const write = target[level]?.bind(target);
    if (!write) continue;
    target[level] = (...values: unknown[]) => write(...values.map(describe));
  }
}
