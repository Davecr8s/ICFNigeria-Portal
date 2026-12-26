import { createHash } from 'node:crypto';

/** What can lose records, stop the previous version or change history. A person must have looked at each. */
const risks: [string, RegExp][] = [
  ['removes a table, schema or type', /\bdrop\s+(table|schema|type|view|materialized\s+view)\b/i],
  ['removes a column', /\bdrop\s+column\b/i],
  ['deletes rows', /\bdelete\s+from\b/i],
  ['empties a table', /(?<!\b(?:before|after|or)\s)\btruncate\s+(?!on\b)/i],
  [
    'changes rows that exist',
    /\bupdate\s+(?!on\b|or\b|of\b)(only\s+)?["a-z_][\w".]*\s+(as\s+\w+\s+|\w+\s+)?set\b/i,
  ],
  ['changes the type of a column', /\balter\s+column\s+\S+\s+(set\s+data\s+)?type\b/i],
  ['makes an existing column required', /\balter\s+column\s+\S+\s+set\s+not\s+null\b/i],
  ['renames something that the previous version uses', /\brename\s+(to|column|constraint)\b/i],
  ['switches rules off', /\bdisable\s+trigger\b|\bsession_replication_role\b/i],
  [
    'adds a required column that the previous version does not fill',
    /\badd\s+column\s+\S+\s+(?![^;]*\bdefault\b)[^;]*\bnot\s+null\b/i,
  ],
];

const plain = (text: string) => text.replaceAll('\r\n', '\n');
export const fingerprintOf = (text: string) =>
  createHash('sha256').update(plain(text)).digest('hex');

/** The body of a function runs later, for one row, and not while migrating. A DO block runs at once, so it stays. */
export function risksOf(text: string): string[] {
  const now = plain(text)
    .replace(/--(?!> statement-breakpoint).*$/gm, '')
    .replace(
      /(create\s+(?:or\s+replace\s+)?function\b[^;]*?\bas\s+)(\$\w*\$)[\s\S]*?\2/gi,
      '$1 body',
    );
  const found = risks.filter(([, pattern]) => pattern.test(now)).map(([words]) => words);
  return removesRule(now) ? [...found, 'removes a rule'] : found;
}

/** A rule that comes back under its own name later in the same file was replaced and not removed. */
function removesRule(now: string): boolean {
  const drop =
    /\bdrop\s+(constraint|trigger|function|index)\s+(?:concurrently\s+)?(?:if\s+exists\s+)?"?(\w+)"?/gi;
  return [...now.matchAll(drop)].some(
    ([whole, kind, name]) =>
      !new RegExp(
        `\\b(add|create)\\s+(or\\s+replace\\s+|unique\\s+|constraint\\s+)*${kind}\\s+"?${name}\\b`,
        'i',
      ).test(now.slice(now.indexOf(whole) + whole.length)),
  );
}

export type Reviewed = Record<string, { sha256: string; risks?: string[]; why?: string }>;

/** Everything that is wrong with the migrations, in words. Empty means that they may run. */
export function checkMigrations(files: Record<string, string>, reviewed: Reviewed): string[] {
  const problems: string[] = [];
  for (const [name, text] of Object.entries(files)) {
    const known = reviewed[name];
    const found = risksOf(text);
    if (!known) problems.push(`${name}: not recorded. Run: npm run check:migrations -- --record`);
    else if (known.sha256 !== fingerprintOf(text))
      problems.push(`${name}: changed after it was recorded. Write a new migration instead`);
    const open = found.filter((risk) => !known?.risks?.includes(risk));
    for (const risk of open) problems.push(`${name}: ${risk}, and nobody has reviewed it`);
    if (known?.risks?.length && !known.why?.trim())
      problems.push(`${name}: its risks need a reason in "why"`);
  }
  for (const name of Object.keys(reviewed))
    if (!(name in files)) problems.push(`${name}: was recorded and is gone`);
  return problems;
}
