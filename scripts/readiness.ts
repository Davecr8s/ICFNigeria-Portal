/** Writes the go or no-go of both releases from tests/release and the other records. It approves nothing. */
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
import { kept, type Results } from '../tests/uat/register';

const read = (file: string) => readFileSync(file, 'utf8');
const results = JSON.parse(read(kept)) as Results;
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
  writeFileSync(
    file,
    await format(writeReadiness(facts, items, signOffs, release), {
      ...(await resolveConfig(file)),
      parser: 'markdown',
    }),
  );
  console.log(`Release ${release}: ${decide(items, signOffs, facts)}. Written to ${file}`);
}
