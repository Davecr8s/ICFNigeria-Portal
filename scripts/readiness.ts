/** Writes docs/release-1a-readiness.md from tests/release/gate.ts and the other records. It approves nothing. */
import { readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import { items, signOffs } from '../tests/release/gate';
import { decide, mistakes, readFacts, writeReadiness } from '../tests/release/readiness';
import { summary, type Results } from '../tests/uat/register';

const read = (file: string) => readFileSync(file, 'utf8');
const { count, blocking } = summary(JSON.parse(read('docs/evidence/p24/results.json')) as Results);
const facts = readFacts(read('docs/gate-0.md'), read('docs/traceability.csv'), {
  passed: count('Passed'),
  failed: count('Failed'),
  blocked: count('Blocked'),
  notRun: count('Not run'),
  blocking,
});
const wrong = mistakes(items, facts);
if (wrong.length) throw new Error(`The checklist claims too much:\n${wrong.join('\n')}`);
const file = 'docs/release-1a-readiness.md';
writeFileSync(
  file,
  await format(writeReadiness(facts), { ...(await resolveConfig(file)), parser: 'markdown' }),
);
console.log(`Release 1A: ${decide(items, signOffs, facts)}. Written to ${file}`);
