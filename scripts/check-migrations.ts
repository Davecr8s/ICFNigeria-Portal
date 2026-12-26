/**
 * Stops a migration that could lose records until a person has looked at it, and any change to one that was recorded.
 *
 *   npm run check:migrations              checks, and changes nothing
 *   npm run check:migrations -- --record  records new ones that have no risk
 *
 * For a risk, a person adds "risks" and "why" to db/reviewed-migrations.json, after the review and never by a program.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import { checkMigrations, fingerprintOf, risksOf, type Reviewed } from './migration-risks';

const list = 'db/reviewed-migrations.json';
const files = Object.fromEntries(
  readdirSync('db/migrations')
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => [name, readFileSync(`db/migrations/${name}`, 'utf8')]),
);
const reviewed = (existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : {}) as Reviewed;
if (process.argv.includes('--record')) {
  for (const [name, text] of Object.entries(files))
    if (!reviewed[name] && !risksOf(text).length) reviewed[name] = { sha256: fingerprintOf(text) };
  writeFileSync(
    list,
    await format(JSON.stringify(reviewed), { ...(await resolveConfig(list)), parser: 'json' }),
  );
}
const problems = checkMigrations(files, reviewed);
for (const problem of problems) console.error(problem);
console.log(`${Object.keys(files).length} migrations, ${problems.length} problems`);
if (problems.length) process.exitCode = 1;
