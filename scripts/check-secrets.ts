/** Looks for secrets and real addresses in every file that Git has or would take. It never prints what it finds. */
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { secretsIn } from './secret-shapes';

const files = execFileSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  },
)
  .split('\0')
  .filter((file) => file && file !== 'package-lock.json');
let read = 0;
const found: string[] = [];
for (const file of files) {
  const info = statSync(file, { throwIfNoEntry: false });
  if (!info?.isFile()) continue;
  if (/(^|\/)\.env(?!\.example$)/.test(file))
    found.push(`${file}: a settings file must not be in Git`);
  const body = readFileSync(file);
  if (body.includes(0)) continue; // A picture or a font.
  read += 1;
  found.push(...secretsIn(file, body.toString('utf8')));
}
for (const one of found) console.error(one);
console.log(`${read} files read, ${found.length} findings`);
if (found.length) process.exitCode = 1;
