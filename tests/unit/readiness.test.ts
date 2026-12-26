import { existsSync, readFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';
import { signOffs, type Item, type SignOff } from '../release/gate';
import {
  checklists,
  decide,
  mistakes,
  readFacts,
  rehearsalOf,
  writeReadiness,
  type Facts,
} from '../release/readiness';
import { kept, type Results } from '../uat/register';

const met: Item = {
  id: 'GO-X',
  area: 'Invented',
  must: 'It is true',
  state: 'Met',
  shown: 'It was seen',
  missing: '',
  who: 'Nobody',
  decisions: ['D01'],
  requirements: ['MEM-01'],
  evidence: [],
};
const signed: SignOff[] = signOffs.map((one) => ({
  ...one,
  signed: { on: '2027-02-01', kept: 'Invented folder' },
}));
const facts = (more: Partial<Facts> = {}): Facts => ({
  decisions: new Map([['D01', true]]),
  accepted: new Map([['MEM-01', true]]),
  gatePassed: true,
  rehearsal: { passed: 1, failed: 0, blocked: 0, person: 0, notRun: 0, blocking: 0 },
  ...more,
});
const rehearsal = facts().rehearsal;

describe('the answer (OPS-09)', () => {
  it('is go only when everything is met, supported and signed', () => {
    expect(decide([met], signed, facts())).toBe('Go');
    // Even then it permits nothing by itself.
    expect(writeReadiness(facts(), [met], signed)).toContain('still not permission to deploy');
  });

  it.each<[string, Item[], SignOff[], Facts]>([
    [
      'one item is only partly met',
      [met, { ...met, state: 'Partly met', missing: 'x' }],
      signed,
      facts(),
    ],
    ['there is no item', [], signed, facts()],
    ['one person has not signed', [met], [...signed.slice(1), signOffs[0]!], facts()],
    ['a person is left out', [met], signed.slice(1), facts()],
    [
      'a signature has no day',
      [met],
      signed.map((one) => ({ ...one, signed: { on: 'soon', kept: 'x' } })),
      facts(),
    ],
    [
      'nobody knows where a signature is',
      [met],
      signed.map((one) => ({ ...one, signed: { on: '2027-02-01', kept: '' } })),
      facts(),
    ],
    ['Gate 0 is not passed', [met], signed, facts({ gatePassed: false })],
    ['a decision is open', [met], signed, facts({ decisions: new Map([['D01', false]]) })],
    ['a decision is unknown', [met], signed, facts({ decisions: new Map() })],
    [
      'a requirement was not accepted',
      [met],
      signed,
      facts({ accepted: new Map([['MEM-01', false]]) }),
    ],
    [
      'another requirement was not accepted',
      [{ ...met, requirements: 'all' }],
      signed,
      facts({
        accepted: new Map([
          ['MEM-01', true],
          ['MEM-02', false],
        ]),
      }),
    ],
    ['a case is blocked', [met], signed, facts({ rehearsal: { ...rehearsal, blocked: 1 } })],
    ['a case waits for a person', [met], signed, facts({ rehearsal: { ...rehearsal, person: 1 } })],
    ['a case failed', [met], signed, facts({ rehearsal: { ...rehearsal, failed: 1 } })],
    ['a case did not run', [met], signed, facts({ rehearsal: { ...rehearsal, notRun: 1 } })],
    [
      'a blocking defect is open',
      [met],
      signed,
      facts({ rehearsal: { ...rehearsal, blocking: 1 } }),
    ],
  ])('is no-go when %s', (_, list, people, known) => {
    expect(decide(list, people, known)).toBe('No-go');
    expect(writeReadiness(known, list, people)).toContain('**Answer: No-go.**');
  });

  it('reads only a plain confirmation as an answer', () => {
    const gate = [
      '| D01 | Question | Advice | Board | Confirmed on 2 January 2027 |',
      '| D02 | Question | Advice | Board | Unconfirmed |',
      '| D10 | Question | Advice | Board | Product lead: yes. Written confirmation not received |',
    ].join('\n');
    const table =
      'id,title,owner,phase,result\nMEM-01,"A, b",X,1A,Passed\nMEM-02,B,X,"1A, 1B",Not run\nEDU-01,C,X,1B,Passed';
    const read = readFacts(gate, table, rehearsal);
    expect([...read.decisions]).toEqual([
      ['D01', true],
      ['D02', false],
      ['D10', false],
    ]);
    expect([...read.accepted]).toEqual([
      ['MEM-01', true],
      ['MEM-02', false],
    ]);
    expect(read.gatePassed).toBe(false);
    expect([...readFacts(gate, table, rehearsal, '1B').accepted]).toEqual([
      ['MEM-02', false],
      ['EDU-01', true],
    ]);
  });
});

describe.each(['1A', '1B'] as const)('the checklist of Release %s', (release) => {
  const read = (file: string) => readFileSync(file, 'utf8');
  const { items, signOffs: people, file } = checklists[release];
  const factsWith = (seen: Facts['rehearsal']) =>
    readFacts(read('docs/gate-0.md'), read('docs/traceability.csv'), seen, release);
  const now = factsWith(rehearsal);

  it('claims nothing that the other records do not support', () => {
    expect(mistakes(items, now)).toEqual([]);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    for (const item of items) {
      for (const id of item.decisions) expect([...now.decisions.keys()], item.id).toContain(id);
      if (item.requirements !== 'all')
        for (const id of item.requirements) expect([...now.accepted.keys()], item.id).toContain(id);
      expect(item.evidence.length, item.id).toBeGreaterThan(0);
      for (const each of item.evidence) expect(existsSync(each), each).toBe(true);
    }
    // Every requirement and part that the playbook names has a place.
    expect(items.some((item) => item.requirements === 'all')).toBe(true);
  });

  // The acceptance run writes this paper itself, and starts this test again when it is written.
  it.skipIf(process.env.UAT_RUN)('is on paper exactly as it is here', async () => {
    const seen = factsWith(rehearsalOf(JSON.parse(read(kept)) as Results, release));
    expect(read(file).replaceAll('\r\n', '\n')).toBe(
      await format(writeReadiness(seen, items, people, release), {
        ...(await resolveConfig(file)),
        parser: 'markdown',
      }),
    );
  });

  it('gives no contact in the runbook that ICF Nigeria has not confirmed', () => {
    const contacts = read('docs/runbooks/operations.md')
      .split('## Contacts')[1]!
      .split('\n## ')[0]!
      .split('\n')
      .filter((line) => line.startsWith('| ') && !/^\| (Role|---)/.test(line));
    expect(contacts.length).toBeGreaterThanOrEqual(6);
    if (!now.decisions.get('D20'))
      for (const line of contacts) expect(line).toMatch(/\| Not confirmed +\| Not confirmed +\|$/);
  });
});
