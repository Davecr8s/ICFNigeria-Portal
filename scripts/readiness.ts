/** Writes the go or no-go of both releases, and what is confirmed for the move, from tests/release and the other records. It approves nothing. */
import { readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import {
  checklists,
  decide,
  mistakes,
  readFacts,
  rehearsalOf,
  writeReadiness,
} from '../tests/release/readiness';
import { actions, cutoverItems, openFor, writeCutover } from '../tests/release/cutover';
import { kept, type Results } from '../tests/uat/register';

const read = (file: string) => readFileSync(file, 'utf8');
const results = JSON.parse(read(kept)) as Results;
async function write(file: string, text: string) {
  writeFileSync(file, await format(text, { ...(await resolveConfig(file)), parser: 'markdown' }));
}
for (const release of ['1A', '1B'] as const) {
  const { items, signOffs, file } = checklists[release];
  const facts = readFacts(
    read('docs/gate-0.md'),
    read('docs/traceability.csv'),
    rehearsalOf(results, release),
    release,
  );
  const wrong = mistakes(items, facts);
  if (wrong.length) throw new Error(`The checklist claims too much:\n${wrong.join('\n')}`);
  await write(file, writeReadiness(facts, items, signOffs, release));
  console.log(`Release ${release}: ${decide(items, signOffs, facts)}. Written to ${file}`);
}
const facts = readFacts(
  read('docs/gate-0.md'),
  read('docs/traceability.csv'),
  rehearsalOf(results, '1A'),
);
const wrong = mistakes(cutoverItems, facts);
if (wrong.length) throw new Error(`The checklist claims too much:\n${wrong.join('\n')}`);
await write('docs/cutover-readiness.md', writeCutover(facts));
for (const action of actions)
  console.log(`Move, ${action}: ${openFor(action, facts).length ? 'No-go' : 'Go'}`);
