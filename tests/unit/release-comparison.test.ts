import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { format, resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';
import {
  blockedBy,
  conditions,
  deferred,
  outcomeOf,
  outcomes,
  readSources,
  releaseTwo,
  sections,
  services,
  writeComparison,
  writeDecision,
  wrongClaims,
  type Known,
} from '../release/comparison';
import { checklists, readFacts, readRequirements, rehearsalOf } from '../release/readiness';
import { cases } from '../uat/cases';
import { kept, type Results } from '../uat/register';

const read = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const results = JSON.parse(read(kept)) as Results;
const factsOf = (release: '1A' | '1B') =>
  readFacts(
    read('docs/gate-0.md'),
    read('docs/traceability.csv'),
    rehearsalOf(results, release),
    release,
  );
const facts = { '1A': factsOf('1A'), '1B': factsOf('1B') };
const known: Known = {
  requirements: readRequirements(read('docs/traceability.csv')),
  sources: readSources(read('docs/requirements.md')),
  accepted: new Map([...facts['1A'].accepted, ...facts['1B'].accepted]),
  decisions: facts['1A'].decisions,
  ...{ results, services, blockedBy, deferred, sections },
};
const everyDecision = new Map([...known.decisions.keys()].map((id) => [id, true]));
const accept = (id: string) => new Map([...known.accepted, [id, true] as const]);
const papers = [
  'release-comparison',
  'release-decision',
  'release-notes',
  'release-evidence',
  'release-launch-checklist',
  'release-sign-off',
  'release-2-proposal',
].map((name) => `docs/${name}.md`);

describe('the final comparison (OPS-08, OPS-09)', () => {
  // A run in progress has new results and the papers of the run before. It checks them again when both are written.
  it.skipIf(process.env.UAT_RUN)('claims nothing that the other records do not support', () => {
    expect(wrongClaims(known)).toEqual([]);
  });

  it('gives each requirement one result, and each section of the proposal a place', () => {
    expect(known.requirements).toHaveLength(81);
    expect([...known.sources.keys()].sort()).toEqual(known.requirements.map(({ id }) => id).sort());
    for (const { id } of known.requirements) expect(outcomes).toContain(outcomeOf(id, known));
    expect(sections.map((one) => one.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const lost = sections.map((one) =>
      one.number === 5 ? { ...one, clauses: one.clauses.slice(1) } : one,
    );
    expect(wrongClaims({ ...known, sections: lost }).join()).toContain('FIN-01 is not under');
    expect(wrongClaims({ ...known, sections: sections.slice(1) }).join()).toContain(
      'Section 1 is missing',
    );
    const silent = [{ number: 1, title: 'x', clauses: [{ text: 'y' }] }, ...sections.slice(1)];
    expect(wrongClaims({ ...known, sections: silent }).join()).toContain('Section 1, "y"');
  });

  it('calls nothing delivered without acceptance, its decisions and its services', () => {
    const none = { ...known, accepted: new Map(known.requirements.map(({ id }) => [id, false])) };
    for (const { id } of known.requirements)
      expect(outcomeOf(id, none), id).not.toBe('Delivered and verified');
    const early = { ...known, accepted: accept('FIN-06') };
    expect(outcomeOf('FIN-06', early)).toBe('Delivered and verified');
    expect(wrongClaims({ ...early, decisions: everyDecision })).toEqual([
      'FIN-06 is called delivered, but this is not connected: Paystack',
    ]);
    // MEM-05 needs no service, only the answer to D06.
    const second = { ...known, accepted: accept('MEM-05') };
    expect(wrongClaims(second)).toEqual(['MEM-05 is called delivered, but a decision is open']);
    expect(wrongClaims({ ...second, decisions: everyDecision })).toEqual([]);
    expect(wrongClaims({ ...known, accepted: accept('OPS-09') }).join()).toContain(
      'OPS-09 was accepted, but is called Blocked',
    );
  });

  it('calls nothing built that the run of the developer did not show', () => {
    const failed = Object.fromEntries(
      Object.entries(results.tests).map(([key, test]) => [
        key,
        { ...test, status: 'failed' as const },
      ]),
    );
    expect(wrongClaims({ ...known, results: { ...results, tests: failed } }).join('\n')).toContain(
      'MEM-05 is called built, but the developer’s run says Failed',
    );
  });

  it('calls a service connected only with a day, a proof and its decision', () => {
    expect(services.every((one) => one.connected === null)).toBe(true);
    const say = (connected: { on: string; proof: string }, decisions = everyDecision) =>
      wrongClaims({
        ...known,
        decisions,
        services: services.map((one) => (one.name === 'Paystack' ? { ...one, connected } : one)),
      });
    expect(say({ on: '2027-02-01', proof: 'package.json' })).toEqual([]);
    expect(say({ on: 'soon', proof: 'package.json' })).toHaveLength(1);
    expect(say({ on: '2027-02-01', proof: 'docs/no-such-file.md' })).toHaveLength(1);
    expect(say({ on: '2027-02-01', proof: 'package.json' }, known.decisions)).toHaveLength(1);
  });

  it('defers nothing without a written decision', () => {
    const later = (decision: string) =>
      wrongClaims({ ...known, deferred: [{ requirement: 'EDU-02', decision }] });
    expect(later('').join()).toContain('EDU-02 is deferred without');
    expect(later('docs/decisions/9999-none.md').join()).toContain('EDU-02 is deferred without');
    expect(later('docs/decisions/0028-events.md')).toEqual([]);
  });

  it('keeps Release 2 out of the requirements, the cases and the comparison', () => {
    const counted = [
      read('docs/requirements.md'),
      read('docs/traceability.csv'),
      read('docs/release-comparison.md'),
      JSON.stringify(cases),
    ].join('\n');
    const proposal = read('docs/release-2-proposal.md');
    const rows = [...proposal.matchAll(/^\| (R2-\d\d) \| (.+?) *\|/gm)].map((row) => [
      row[1],
      row[2],
    ]);
    expect(rows).toEqual(releaseTwo.map((one) => [one.id, one.title]));
    for (const { id } of releaseTwo) expect(counted).not.toContain(id);
    expect(proposal).toContain('Nothing here is approved, promised, priced or planned for a day');
    expect(proposal).not.toMatch(/₦|\bNGN\b|\b20\d\d\b/);
  });
});

describe('the papers of the release', () => {
  const written = async (file: string, text: string) =>
    expect(read(file)).toBe(
      await format(text, { ...(await resolveConfig(file)), parser: 'markdown' }),
    );
  it.skipIf(process.env.UAT_RUN)('are exactly as the records give them', async () => {
    await written('docs/release-comparison.md', writeComparison(known));
    await written('docs/release-decision.md', writeDecision(facts));
  });

  it.each(papers)('%s has no dead link and does not claim that all is finished', (file) => {
    const text = read(file);
    const dead = [...text.matchAll(/\]\(([^)\s#]+)(?:#[^)\s]+)?\)/g)]
      .map((match) => path.join('docs', match[1]!))
      .filter((target) => !existsSync(target));
    expect(dead).toEqual([]);
    expect(text).not.toMatch(
      /100 ?%|\b(?:fully|totally|completely) (?:complete|done|delivered|tested|secure)/i,
    );
  });

  it('put every item and every signature under a condition', () => {
    const lists = [checklists['1A'], checklists['1B']];
    expect(conditions.flatMap((one) => one.items).sort()).toEqual(
      lists.flatMap((one) => one.items.map((item) => item.id)).sort(),
    );
    const roles = [...new Set(lists.flatMap((one) => one.signOffs.map((person) => person.role)))];
    expect(conditions.flatMap((one) => one.signers).sort()).toEqual(roles.sort());
    const pages = [...read('docs/release-sign-off.md').matchAll(/^## (.+)$/gm)].map(
      (row) => row[1],
    );
    expect([...pages].sort()).toEqual(roles.sort());
  });

  it('name a person, a permission and a reason to stop for each step of the launch', () => {
    const rows = read('docs/release-launch-checklist.md')
      .split('\n')
      .filter((line) => /^\| \[.\]/.test(line))
      .map((line) =>
        line
          .split('|')
          .slice(1, -1)
          .map((cell) => cell.trim()),
      );
    expect(rows.length).toBeGreaterThan(20);
    for (const row of rows) {
      expect(row).toHaveLength(5);
      expect(row.every(Boolean), row[1]).toBe(true);
      // Nothing was done yet.
      expect(row[0]).toBe('[ ]');
    }
  });

  it('list every folder of evidence, and none that is gone', () => {
    const real = readdirSync('docs/evidence').filter(
      (name) => readdirSync(`docs/evidence/${name}`).length,
    );
    const told = [...read('docs/release-evidence.md').matchAll(/^\| `evidence\/(p\d\d[a-z]?)`/gm)];
    expect(told.map((row) => row[1])).toEqual(real.sort());
  });
});
