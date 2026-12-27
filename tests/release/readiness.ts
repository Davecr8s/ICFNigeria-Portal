import { cases } from '../uat/cases';
import { releaseOf, summary, type Requirement, type Results } from '../uat/register';
import { items, signOffs, type Item, type SignOff } from './gate';
import { items1B, signOffs1B } from './gate-1b';

export type Release = '1A' | '1B';
export const checklists = {
  '1A': { items, signOffs, file: 'docs/release-1a-readiness.md', source: 'tests/release/gate.ts' },
  '1B': {
    items: items1B,
    signOffs: signOffs1B,
    file: 'docs/release-1b-readiness.md',
    source: 'tests/release/gate-1b.ts',
  },
} as const;

/** What the other records say. A checklist that claims more than they do is wrong. */
export type Facts = {
  /** Decision number and whether ICF Nigeria has answered it. */
  decisions: Map<string, boolean>;
  /** The result of the acceptance test of each requirement of this release. */
  accepted: Map<string, boolean>;
  gatePassed: boolean;
  rehearsal: {
    passed: number;
    failed: number;
    blocked: number;
    /** Cases that only a person can judge, and nobody has. */
    person: number;
    notRun: number;
    blocking: number;
  };
};

/** The developer's rehearsal of the cases of one release. */
export function rehearsalOf(results: Results, release: Release): Facts['rehearsal'] {
  const { count, blocking } = summary(
    results,
    cases.filter((one) => releaseOf(one) === release),
    undefined,
    cases,
  );
  return {
    passed: count('Passed'),
    failed: count('Failed'),
    blocked: count('Blocked'),
    person: count('Needs a person'),
    notRun: count('Not run'),
    blocking,
  };
}

const csv = (line: string) =>
  [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
    (match) => match[1] ?? match[2] ?? '',
  );

const rowsOf = (traceability: string) => traceability.trim().split(/\r?\n/).slice(1).map(csv);
export const readRequirements = (traceability: string): Requirement[] =>
  rowsOf(traceability).map((cells) => ({ id: cells[0]!, title: cells[1]!, phase: cells[3]! }));

export function readFacts(
  gate: string,
  traceability: string,
  rehearsal: Facts['rehearsal'],
  release: Release = '1A',
): Facts {
  const decisions = new Map<string, boolean>();
  for (const line of gate.split(/\r?\n/)) {
    const cells = line.split('|').map((cell) => cell.trim());
    // Only a plain "Confirmed" counts. A partial answer says what is still open.
    if (/^D\d\d$/.test(cells[1] ?? ''))
      decisions.set(cells[1]!, /^Confirmed\b/.test(cells.at(-2)!));
  }
  const accepted = new Map<string, boolean>();
  for (const cells of rowsOf(traceability))
    if (cells[3]!.includes(release)) accepted.set(cells[0]!, cells.at(-1) === 'Passed');
  return { decisions, accepted, gatePassed: /Gate status: PASSED/.test(gate), rehearsal };
}

/** Everything that keeps one item from being met, by the other records. */
export function unmet(item: Item, facts: Facts): string[] {
  const requirements = item.requirements === 'all' ? [...facts.accepted.keys()] : item.requirements;
  return [
    ...item.decisions.filter((id) => !facts.decisions.get(id)),
    ...requirements.filter((id) => !facts.accepted.get(id)),
  ];
}

/** Mistakes in the checklist itself. */
export function mistakes(list: Item[], facts: Facts): string[] {
  return list.flatMap((item) => {
    const open = unmet(item, facts);
    if (item.state !== 'Met')
      return item.missing ? [] : [`${item.id} does not say what is missing`];
    return [
      ...(open.length ? [`${item.id} is marked Met, but these are open: ${open.join(', ')}`] : []),
      ...(item.missing ? [`${item.id} is marked Met, but something is missing`] : []),
    ];
  });
}

export function decide(list: Item[], people: SignOff[], facts: Facts): 'Go' | 'No-go' {
  const { failed, blocked, person, notRun, blocking } = facts.rehearsal;
  const ready =
    list.length > 0 &&
    list.every((item) => item.state === 'Met') &&
    mistakes(list, facts).length === 0 &&
    facts.gatePassed &&
    failed + blocked + person + notRun + blocking === 0 &&
    // Six people sign each release. With fewer in the list, somebody was left out.
    people.length >= 6 &&
    people.every((one) => one.signed && /^\d{4}-\d\d-\d\d$/.test(one.signed.on) && one.signed.kept);
  return ready ? 'Go' : 'No-go';
}

const cell = (text: string) => text.replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ');
const row = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`;
export const table = (heads: string[], rows: string[][]) =>
  [row(heads), row(heads.map(() => '---')), ...rows.map(row)].join('\n');
export const link = (file: string) =>
  `[${file.split('/').at(-1)}](${file.startsWith('docs/') ? file.slice(5) : `../${file}`})`;

const whileNoGo: Record<Release, string[]> = {
  '1A': [
    '1. **Renewals stay on the route that the Board approves (D01).** The portal takes no payment. If D01 is not approved by 1 January 2027, there is no approved route, and the Board must say what members should do. We do not choose one for it.',
    '2. **Each renewal has one reference of its own,** given once by the register’s keepers and never used again. See the [interim renewals runbook](runbooks/interim-renewals.md).',
    '3. **One register is the only record.** Nobody enters a January renewal in the portal by hand.',
    '4. **The register goes in once, later,** after both directors agree its totals with the bank and approve it. The portal refuses a second import, a second invoice for the same year and a bank line that the register counted.',
    '5. **The existing website and lists stay as they are.** The website does not link to the portal.',
    '6. Staging may be prepared once D17 is decided and its deployment is approved. It holds invented data only.',
  ],
  '1B': [
    '1. **Events, attendance and certificates stay as ICF Nigeria does them today.** Nobody is asked to register in the portal, and it issues no certificate.',
    '2. **Minutes and decisions stay where the Secretary keeps them.** No real minute is loaded.',
    '3. **Officers change in the way that ICF Nigeria uses now.** The portal has no real officer yet.',
    '4. Each part has a setting of its own and is closed on a server until its rules are approved. Release 1A may open without them.',
  ],
};

/** The whole of docs/release-1a-readiness.md, or of the one for Release 1B. */
export function writeReadiness(
  facts: Facts,
  list = items,
  people = signOffs,
  release: Release = '1A',
): string {
  const answer = decide(list, people, facts);
  const count = (state: Item['state']) => list.filter((item) => item.state === state).length;
  const passed = [...facts.accepted.values()].filter(Boolean).length;
  const waiting = [...new Set(list.flatMap((item) => item.decisions))]
    .filter((id) => !facts.decisions.get(id))
    .sort();
  const { rehearsal } = facts;
  return `${[
    `# Release ${release}: go or no-go`,
    `Made by \`npm run readiness\`. Do not edit it by hand: change \`${checklists[release].source}\` and run the command again.`,
    `**Answer: ${answer}.**`,
    answer === 'Go'
      ? 'Every item is met and every person has signed. **This is still not permission to deploy, use real data, invite members or open payments.** Each needs its own written approval, for that action (P38).'
      : 'The portal is not ready for members. It stays on the development computer with invented data. Nothing may be deployed, no real record may be loaded, and online payment stays closed.',
    table(
      ['State', 'Items'],
      (['Met', 'Partly met', 'Not met', 'Not started'] as const).map((state) => [
        state,
        String(count(state)),
      ]),
    ),
    [
      `- Requirements of Release ${release} that passed acceptance: ${passed} of ${facts.accepted.size}`,
      `- Gate 0: ${facts.gatePassed ? 'passed' : 'not passed'}`,
      `- Developer’s rehearsal: ${rehearsal.passed} cases passed, ${rehearsal.failed} failed, ${rehearsal.blocked} blocked, ${rehearsal.person} need a person, ${rehearsal.notRun} not run. See the [UAT register](uat-register.md)`,
      `- Defects that block the release and are open: ${rehearsal.blocking}`,
      `- Decisions that these items wait for: ${waiting.join(', ') || 'none'}. The questions are on the [Gate 0 sheet](gate-0.md)`,
    ].join('\n'),
    '## Checklist',
    '"Partly met" means that the developer has shown something with invented data on one computer. It never means that ICF Nigeria accepted it.',
    table(
      [
        'ID',
        'Item',
        'What must be true',
        'State',
        'Shown so far',
        'Still needed',
        'Who acts',
        'Decisions',
        'Evidence',
      ],
      list.map((item) => [
        item.id,
        item.area,
        item.must,
        `**${item.state}**`,
        item.shown,
        item.missing || 'Nothing',
        item.who,
        item.decisions.join(', '),
        item.evidence.map(link).join(', '),
      ]),
    ),
    '## Sign-off',
    'Nobody may sign for another person, and the developer may not sign as technical reviewer. Names and signed papers stay outside this project. Here we note only the day, and where the paper is kept.',
    table(
      ['Who', 'Confirms', 'Signed on', 'Kept'],
      people.map((one) => [
        one.role,
        one.confirms,
        one.signed?.on ?? 'Not signed',
        one.signed?.kept ?? '',
      ]),
    ),
    '## While the answer is no-go',
    whileNoGo[release].join('\n'),
    '## If the answer becomes go',
    [
      '1. Repeat the checks of steps P34 to P38 on staging, with the build that is to be released, and run this command again.',
      '2. Ask the Board, or its delegate, for a separate written approval of the live change: which build, which day, which data, and who may stop it.',
      '3. Follow the [cutover runbook](runbooks/cutover.md). Stop at the first condition in "When to stop".',
      release === '1A'
        ? '4. Repeat all of it for Release 1B. An approval for 1A does not cover 1B.'
        : '4. An approval for 1A does not cover this release, and this one does not cover a part that is still closed.',
    ].join('\n'),
  ].join('\n\n')}\n`;
}
