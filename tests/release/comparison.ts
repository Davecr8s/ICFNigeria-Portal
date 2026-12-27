/**
 * The final comparison with the proposal (P40). `npm run readiness` turns this into docs/release-comparison.md and
 * docs/release-decision.md. Results are worked out from the other records. Only what no record can say is written here,
 * and `wrongClaims` refuses a claim that they do not support.
 */
import { existsSync } from 'node:fs';
import { defects } from '../uat/cases';
import { shownFor, summary, type Requirement, type Results } from '../uat/register';
import { type SignOff } from './gate';
import { checklists, decide, link, table, type Facts, type Release } from './readiness';

export const outcomes = [
  'Delivered and verified',
  'Built, not accepted',
  'Blocked',
  'Deferred by approved change',
  'Out of scope',
] as const;
export type Outcome = (typeof outcomes)[number];

/** Something outside the portal that ICF Nigeria must supply. Tried with a stand-in is not connected. */
export type Service = {
  name: string;
  decision: string;
  /** What was used instead. */
  tried: string;
  requirements: string[];
  /** The day of the test with the real service, and the file that shows it. */
  connected: { on: string; proof: string } | null;
};
export const services: Service[] = [
  {
    name: 'Hosting, address and certificate',
    decision: 'D17',
    tried: 'One Windows computer. No server exists, not even for staging',
    requirements: ['OPS-01', 'OPS-03', 'OPS-04', 'OPS-07', 'SEC-04', 'SEC-09', 'UX-04', 'MIG-04'],
    connected: null,
  },
  {
    name: 'Paystack',
    decision: 'D09',
    tried: 'A practice provider. The connection to Paystack is not built',
    requirements: ['FIN-05', 'FIN-06', 'FIN-11', 'SEC-06'],
    connected: null,
  },
  {
    name: 'Files of the bank and of payouts',
    decision: 'D09',
    tried: 'Invented files. No real layout was seen',
    requirements: ['FIN-11', 'FIN-13'],
    connected: null,
  },
  {
    name: 'Email',
    decision: 'D18',
    tried:
      'Messages saved on the computer, and a pretend Resend for staging. Without a service nobody can sign in on a server',
    requirements: [
      ...['MEM-01', 'MEM-02', 'MEM-04', 'MEM-12', 'EDU-03', 'SEC-01'],
      ...['MIG-04', 'OPS-04', 'OPS-05'],
    ],
    connected: null,
  },
  {
    name: 'File storage',
    decision: 'D19',
    tried: 'A folder on the computer. A server refuses every upload',
    requirements: ['MEM-01', 'SEC-07', 'EDU-08', 'GOV-03', 'OPS-03'],
    connected: null,
  },
  {
    name: 'Virus scanning',
    decision: 'D19',
    tried: 'A check that finds only the standard test file',
    requirements: ['MEM-01', 'SEC-07', 'GOV-03'],
    connected: null,
  },
  {
    name: 'Zoom',
    decision: 'D13',
    tried: 'A practice Zoom, and attendance from an invented file',
    requirements: ['EDU-04', 'EDU-05'],
    connected: null,
  },
  {
    name: 'Reports of ICF Global and the Master List',
    decision: 'D04',
    tried: 'Invented files. No real layout was seen',
    requirements: ['MEM-07', 'MIG-01', 'MIG-03', 'MIG-04'],
    connected: null,
  },
];

/**
 * A part of the requirement itself cannot exist without ICF Nigeria: a server, an account, a name or an approval.
 * Papers, stand-ins and rehearsals do not take its place. The words say what is ready.
 */
export const blockedBy: Record<string, string> = {
  'SEC-09': 'No supplier, contract or place for the data exists, and no privacy lead is named',
  'UX-03': 'Nobody whom the Board named has approved the screens',
  'OPS-02': 'No access to the present website, server or domain was given',
  'OPS-08': 'The acceptance cases are not agreed, and no owner has performed one',
  'OPS-09': 'Nobody has signed. The papers to sign are ready',
  'OPS-10': 'No starting figure was recorded. The measures and their sources are ready',
  'MIG-01': 'No list, owner or anonymous sample was received',
  'MIG-04': 'No real record may move. The whole day was rehearsed with invented files',
  'FIN-05':
    'The connection to Paystack is not built. The checks were tried with a practice provider',
  'EDU-04':
    'The Zoom account is unknown. The queue and its failures were tried with a practice Zoom',
  'SEC-04': 'There is no server, so no encrypted connection. Backups are encrypted',
  'SEC-07': 'No storage or scanner is chosen. Access and type checks were tried on the computer',
  'SEC-08':
    'The notice is a placeholder, and no purpose or period is approved. Requests of members have a process',
  'UX-04':
    'The portal has no address, so the website cannot link to it. The settings for the links are ready',
  'OPS-01': 'Only development and test exist. The settings of staging and production are ready',
  'OPS-03': 'No schedule runs, and no targets are agreed. A backup was restored on the computer',
  'OPS-05': 'No email service is chosen. The queue and its repeats were tried without one',
  'OPS-06': 'Nobody is named for an incident. The runbooks and the drill are ready',
  'OPS-07': 'ICF Nigeria gave no expected number of people. The load was tried with our own guess',
  'OPS-11': 'Nobody was trained, and no support is agreed. Guides and training papers are ready',
  'MIG-05': 'The route for renewals in January 2027 is not approved. The register is ready',
};

/** Only with a written decision. Nothing is deferred today. */
export const deferred: { requirement: string; decision: string }[] = [];

type Clause = {
  text: string;
  /** The requirements that carry it. */
  by?: string[];
  /** Used only where no requirement carries it. */
  outcome?: 'Blocked' | 'Out of scope';
  why?: string;
};
export type Section = { number: number; title: string; clauses: Clause[] };
export const sections: Section[] = [
  {
    number: 1,
    title: 'Executive recommendation',
    clauses: [
      {
        text: 'One verified member record, payments tied to a person and purpose, one path from event to certificate, and oversight by role',
        by: ['MEM-05', 'MEM-09', 'FIN-04', 'EDU-08', 'GOV-01'],
      },
      {
        text: 'The Board approves the direction and names owners',
        outcome: 'Blocked',
        why: 'No written approval (D26) and no names (D16) were received',
      },
      {
        text: '1 January 2027 is a wish, not a promised day. Continuity comes first',
        by: ['MIG-05'],
      },
    ],
  },
  {
    number: 2,
    title: 'Discovery and proposed response',
    clauses: [
      { text: 'Wrong dues and Global checks', by: ['MEM-07', 'MEM-10', 'FIN-01'] },
      { text: 'Unpaid members in WhatsApp', by: ['MEM-12', 'MEM-16', 'MEM-17'] },
      { text: 'Incomplete member data', by: ['MEM-13', 'MEM-18', 'MIG-02'] },
      { text: 'Joining forms that nobody sees', by: ['MEM-02', 'MEM-03', 'MEM-04'] },
      { text: 'Transfers without a name or purpose', by: ['FIN-04', 'FIN-08'] },
      { text: 'Zoom and certificates by hand', by: ['EDU-03', 'EDU-05', 'EDU-07', 'EDU-08'] },
      { text: 'Changes of leadership', by: ['GOV-03', 'GOV-04', 'GOV-05', 'GOV-06'] },
    ],
  },
  {
    number: 3,
    title: 'Architecture and platform scope',
    clauses: [
      { text: 'Links from the public website, in its look', by: ['UX-03', 'UX-04'] },
      { text: 'Member, staff and Board areas', by: ['UX-05', 'MEM-19'] },
      {
        text: 'Checked access, private files and background work',
        by: ['SEC-02', 'SEC-07', 'OPS-05'],
      },
      {
        text: 'Payment, Global, Zoom, email and bank connections',
        by: ['FIN-05', 'FIN-11', 'MEM-07', 'EDU-04', 'OPS-05'],
      },
      {
        text: 'A staging environment, after an inspection of the present one',
        by: ['OPS-01', 'OPS-02'],
      },
      {
        text: 'A direct connection to ICF Global, or a new public website',
        outcome: 'Out of scope',
        why: 'The proposal does not assume the first, and does not include the second',
      },
    ],
  },
  {
    number: 4,
    title: 'Membership and identity',
    clauses: [
      { text: 'A. Apply, review, pay and activate', by: ['MEM-01', 'MEM-02', 'MEM-03', 'MEM-04'] },
      {
        text: 'B. Link identities, verify, invoice and renew',
        by: ['MEM-06', 'MEM-07', 'MEM-08', 'MEM-10', 'MEM-11', 'MEM-12'],
      },
      { text: 'C. Profile and directory', by: ['MEM-13', 'MEM-14', 'MEM-15'] },
      { text: 'One Chapter ID for life, and three separate statuses', by: ['MEM-05', 'MEM-09'] },
    ],
  },
  {
    number: 5,
    title: 'Finance',
    clauses: [
      { text: 'Fees, invoices and purposes', by: ['FIN-01', 'FIN-02', 'FIN-03', 'FIN-04'] },
      { text: 'Payments confirmed by the provider, once', by: ['FIN-05', 'FIN-06', 'SEC-06'] },
      {
        text: 'Part payments, unknown transfers, refunds and reversals',
        by: ['FIN-07', 'FIN-08', 'FIN-09'],
      },
      { text: 'Receipts, payouts and the bank', by: ['FIN-10', 'FIN-11', 'FIN-13'] },
      { text: 'Search and export', by: ['FIN-12'] },
    ],
  },
  {
    number: 6,
    title: 'Events, attendance and certificates',
    clauses: [
      { text: 'Events, registration and Zoom', by: ['EDU-01', 'EDU-02', 'EDU-03', 'EDU-04'] },
      { text: 'Attendance and who qualifies', by: ['EDU-05', 'EDU-06', 'EDU-07'] },
      { text: 'Certificates, corrections and withdrawals', by: ['EDU-08', 'EDU-09'] },
      { text: 'Reports, tried with one realistic webinar', by: ['EDU-10'] },
      { text: 'No CCE credit by the portal itself', by: ['EDU-11'] },
    ],
  },
  {
    number: 7,
    title: 'Governance and roles',
    clauses: [
      { text: 'A role matrix, enforced on the server', by: ['SEC-02', 'SEC-05', 'GOV-05'] },
      {
        text: 'Totals for Membership, Finance and the Board',
        by: ['MEM-16', 'FIN-14', 'GOV-01', 'GOV-02'],
      },
      { text: 'Minutes and decisions', by: ['GOV-03', 'GOV-04'] },
      { text: 'Handover of an office', by: ['GOV-06'] },
    ],
  },
  {
    number: 8,
    title: 'Data and migration',
    clauses: [
      { text: 'One source for each fact', by: ['MEM-06', 'MEM-08', 'FIN-01'] },
      { text: 'Inventory of the sources', by: ['MIG-01'] },
      { text: 'Clean, try and import with approval', by: ['MIG-02', 'MIG-03', 'MIG-04'] },
    ],
  },
  {
    number: 9,
    title: 'Security, privacy and reliability',
    clauses: [
      { text: 'Accounts, access, audit and exports', by: ['SEC-01', 'SEC-02', 'SEC-03', 'SEC-05'] },
      { text: 'Encryption, card details and files', by: ['SEC-04', 'SEC-06', 'SEC-07'] },
      { text: 'Privacy notice, rights, contracts and place of the data', by: ['SEC-08', 'SEC-09'] },
      {
        text: 'Environments, recovery, alerts and incidents',
        by: ['OPS-01', 'OPS-03', 'OPS-04', 'OPS-06'],
      },
      {
        text: 'Expected load, small screens, keyboard and slow connections',
        by: ['OPS-07', 'UX-01', 'UX-02'],
      },
    ],
  },
  {
    number: 10,
    title: 'Roadmap and January continuity',
    clauses: [
      {
        text: 'Gate 0: design, owners, samples and policies agreed',
        outcome: 'Blocked',
        why: 'No answer was received. Features were built with labelled defaults and stay closed',
      },
      {
        text: 'Release 1A: membership and finance',
        by: ['MEM-04', 'FIN-05', 'FIN-14', 'GOV-01', 'GOV-05', 'OPS-02', 'OPS-08'],
      },
      {
        text: 'Release 1B: education and governance',
        by: ['EDU-08', 'GOV-03', 'GOV-06', 'OPS-08'],
      },
      {
        text: 'January 2027: the present route, one register, one import',
        by: ['MIG-05', 'MIG-06'],
      },
      {
        text: 'Release 2: enrichment',
        outcome: 'Out of scope',
        why: 'Only after the core is proven, and only if the Board asks. See the [proposal](release-2-proposal.md)',
      },
    ],
  },
  {
    number: 11,
    title: 'Acceptance and measures',
    clauses: [
      {
        text: 'The agreed cases pass on staging, and no blocking defect is open',
        by: ['OPS-08', 'UX-01'],
      },
      { text: 'Starting figures and measures', by: ['OPS-10'] },
      { text: 'Sign-off by the owners, an independent reviewer and the Board', by: ['OPS-09'] },
    ],
  },
  {
    number: 12,
    title: 'Deliverables and approval',
    clauses: [
      { text: 'Guides, training, handover and support', by: ['OPS-11'] },
      {
        text: 'Migration logs of real data, evidence of a deployment, and accounts handed to ICF Nigeria',
        outcome: 'Blocked',
        why: 'There is no server, no account and no real data. Plans and rehearsals only',
      },
      {
        text: 'Commerce, ICW tickets, publishing and promotion',
        outcome: 'Out of scope',
        why: 'The proposal asks for a separate validation',
      },
    ],
  },
];

/** Ideas for later. They count for nothing here. */
export const releaseTwo = [
  { id: 'R2-01', title: 'Richer directory' },
  { id: 'R2-02', title: 'Richer member resources' },
  { id: 'R2-03', title: 'Engagement' },
  { id: 'R2-04', title: 'Better reports' },
  { id: 'R2-05', title: 'More connections, each tested first' },
] as const;

/** Decision numbers and sections that the register names for each requirement. */
export function readSources(register: string) {
  const found = new Map<string, { sections: number[]; decisions: string[] }>();
  for (const line of register.split(/\r?\n/)) {
    if (!/^\| [A-Z]+-\d\d /.test(line)) continue;
    const cells = line.split('|').map((one) => one.trim());
    if (cells.length < 10) continue;
    found.set(cells[1]!, {
      sections: [...cells[3]!.matchAll(/§(\d+)/g)].map((match) => Number(match[1])),
      decisions: [...cells[5]!.matchAll(/D\d\d/g)].map((match) => match[0]),
    });
  }
  return found;
}

export type Known = {
  requirements: Requirement[];
  sources: ReturnType<typeof readSources>;
  /** Of both releases together. */
  accepted: Map<string, boolean>;
  decisions: Map<string, boolean>;
  results: Results;
  services: Service[];
  blockedBy: Record<string, string>;
  deferred: typeof deferred;
  sections: Section[];
};

/** Judging every case takes a second or two, so it happens once for each set of results. */
const judgedOnce = new WeakMap<Results, ReturnType<typeof summary>['judged']>();
function developerRun(id: string, { results }: Known) {
  const judged = judgedOnce.get(results) ?? summary(results).judged;
  judgedOnce.set(results, judged);
  return shownFor(id, judged);
}

export function outcomeOf(id: string, known: Known): Outcome {
  if (known.deferred.some((one) => one.requirement === id)) return 'Deferred by approved change';
  if (known.blockedBy[id]) return 'Blocked';
  return known.accepted.get(id) ? 'Delivered and verified' : 'Built, not accepted';
}
const missingServices = (id: string, known: Known) =>
  known.services.filter((one) => !one.connected && one.requirements.includes(id));

export function wrongClaims(known: Known): string[] {
  const ids = known.requirements.map((one) => one.id);
  const carried = new Map<string, number[]>();
  for (const { number, clauses } of known.sections)
    for (const { by = [] } of clauses)
      for (const id of by) carried.set(id, [...(carried.get(id) ?? []), number]);
  const named = [
    ...carried.keys(),
    ...Object.keys(known.blockedBy),
    ...known.deferred.map((one) => one.requirement),
    ...known.services.flatMap((one) => one.requirements),
  ];
  return [
    ...[...new Set(named)].filter((id) => !ids.includes(id)).map((id) => `${id} is no requirement`),
    ...Array.from({ length: 12 }, (_, at) => at + 1)
      .filter((number) => known.sections.filter((one) => one.number === number).length !== 1)
      .map((number) => `Section ${number} is missing or named twice`),
    ...known.sections.flatMap(({ number, clauses }) => [
      ...(clauses.length ? [] : [`Section ${number} says nothing`]),
      ...clauses
        .filter((one) => (one.by?.length ? one.outcome : !one.outcome || !one.why))
        .map((one) => `Section ${number}, "${one.text}": requirements, or a result and its reason`),
    ]),
    ...known.services
      .filter(({ connected, decision }) =>
        connected
          ? !/^\d{4}-\d\d-\d\d$/.test(connected.on) ||
            !existsSync(connected.proof) ||
            !known.decisions.get(decision)
          : !known.decisions.has(decision),
      )
      .map((one) => `${one.name} is called connected without a day, a proof and ${one.decision}`),
    ...known.deferred
      .filter(
        (one) => !/^docs\/decisions\/\d{4}-.+\.md$/.test(one.decision) || !existsSync(one.decision),
      )
      .map((one) => `${one.requirement} is deferred without a written decision`),
    ...ids.flatMap((id) => {
      const outcome = outcomeOf(id, known);
      const run = developerRun(id, known).result;
      const cited = known.sources.get(id)?.sections ?? [];
      const missing = missingServices(id, known).map((one) => one.name);
      return [
        ...(cited.length && cited.every((number) => carried.get(id)?.includes(number))
          ? []
          : [`${id} is not under each section that the register names: ${cited.join(', ')}`]),
        ...(outcome === 'Built, not accepted' && !run.startsWith('Passed')
          ? [`${id} is called built, but the developer’s run says ${run}`]
          : []),
        ...(outcome === 'Delivered and verified' && missing.length
          ? [`${id} is called delivered, but this is not connected: ${missing.join(', ')}`]
          : []),
        ...(outcome === 'Delivered and verified' &&
        known.sources.get(id)!.decisions.some((one) => !known.decisions.get(one))
          ? [`${id} is called delivered, but a decision is open`]
          : []),
        ...(outcome !== 'Delivered and verified' && known.accepted.get(id)
          ? [`${id} was accepted, but is called ${outcome}`]
          : []),
      ];
    }),
  ];
}

const tally = (ids: string[], known: Known) =>
  outcomes
    .map((name) => [name, ids.filter((id) => outcomeOf(id, known) === name).length] as const)
    .filter(([, count]) => count)
    .map(([name, count]) => `${name}: ${count}`)
    .join('. ');

export function writeComparison(known: Known): string {
  const ids = known.requirements.map((one) => one.id);
  const count = (name: Outcome) => ids.filter((id) => outcomeOf(id, known) === name).length;
  const outside = known.sections
    .flatMap((one) => one.clauses)
    .filter((one) => one.outcome === 'Out of scope').length;
  return `${[
    '# Final comparison with the proposal',
    'Made by `npm run readiness`. Do not edit it by hand: change `tests/release/comparison.ts` and run the command again.',
    `**${count('Delivered and verified')} of ${ids.length} requirements are delivered and verified.** "Built" means that it works with invented data on one development computer. It does not mean finished: no owner of ICF Nigeria has accepted it, and nothing runs on a server. The answer for both releases is in [the decision](release-decision.md).`,
    table(
      ['Result', 'Requirements', 'Meaning'],
      [
        [
          'Delivered and verified',
          'Its owner accepted it, every decision is answered, and every service that it needs is connected',
        ],
        ['Built, not accepted', 'The developer’s cases passed with invented data and stand-ins'],
        [
          'Blocked',
          'A part of the requirement cannot exist without ICF Nigeria: a server, an account, a name or an approval. What is ready is said beside it',
        ],
        ['Deferred by approved change', 'Only with a written decision'],
        ['Out of scope', `No requirement. ${outside} parts of the proposal, named below`],
      ].map(([name, meaning]) => [name!, String(count(name as Outcome)), meaning!]),
    ),
    'Developer’s run: [UAT register](uat-register.md). Owner, step and evidence of each requirement: [traceability](traceability.csv). What each piece of evidence proves: [evidence index](release-evidence.md).',
    '## Services outside the portal',
    'A stand-in proves how the portal behaves. It does not prove the connection.',
    table(
      ['Service', 'State', 'Tried with', 'Waits for', 'Requirements that need it'],
      known.services.map((one) => [
        one.name,
        one.connected
          ? `Connected on ${one.connected.on}: ${link(one.connected.proof)}`
          : '**Not connected**',
        one.tried,
        one.connected ? 'Nothing' : one.decision,
        one.requirements.join(', '),
      ]),
    ),
    '## The proposal, section by section',
    'A section names every requirement that the register takes from it.',
    ...known.sections.flatMap(({ number, title, clauses }) => [
      `### Section ${number}. ${title}`,
      table(
        ['The proposal says', 'Requirements', 'Result'],
        clauses.map((one) => [
          one.text,
          one.by?.join(', ') ?? 'None',
          one.by ? tally(one.by, known) : `**${one.outcome}.** ${one.why}`,
        ]),
      ),
    ]),
    '## Every requirement',
    '"Waits for" names open decisions of the [Gate 0 sheet](gate-0.md) and services that are not connected. A requirement that waits for nothing still needs the acceptance of its owner.',
    table(
      ['ID', 'What it is', 'Release', 'Result', 'Developer’s run', 'Waits for', 'Cases'],
      known.requirements.map(({ id, title, phase }) => {
        const run = developerRun(id, known);
        const open = (known.sources.get(id)?.decisions ?? []).filter(
          (one) => !known.decisions.get(one),
        );
        return [
          id,
          title,
          phase,
          `**${outcomeOf(id, known)}**${known.blockedBy[id] ? `. ${known.blockedBy[id]}` : ''}`,
          run.result,
          [...open, ...missingServices(id, known).map((one) => one.name)].join(', ') || 'Its owner',
          run.cases,
        ];
      }),
    ),
  ].join('\n\n')}\n`;
}

/** What P40 asks for before a release, with the items and signatures that show it. */
export const conditions: { must: string; items: string[]; signers: string[] }[] = [
  {
    must: 'Membership and Finance confirm that the core work goes on without a break',
    items: ['GO-1A-06', 'GO-1A-07', 'GO-1A-08', 'GO-1A-18'],
    signers: ['Membership Director', 'Finance Director'],
  },
  {
    must: 'The owner of Education and the ratified approvers accept events and certificates',
    items: ['GO-1B-03', 'GO-1B-05', 'GO-1B-06'],
    signers: ['Education Director', 'Approvers of certificates, once ratified (D11)'],
  },
  {
    must: 'The Secretary and the President reviewed access, minutes and handovers',
    items: ['GO-1A-04', 'GO-1B-07', 'GO-1B-08', 'GO-1B-09'],
    signers: ['President', 'Secretary'],
  },
  {
    must: 'A qualified person who did not build the portal reviewed it',
    items: ['GO-1A-11', 'GO-1A-13', 'GO-1B-10'],
    signers: ['Technical reviewer, independent of the developer'],
  },
  { must: 'No defect that blocks a release is open', items: ['GO-1A-02'], signers: [] },
  { must: 'A restore succeeded, on a server', items: ['GO-1A-09'], signers: [] },
  {
    must: 'Privacy and each supplier are reviewed and decided',
    items: ['GO-1A-05', 'GO-1A-14', 'GO-1A-15', 'GO-1B-04'],
    signers: [],
  },
  { must: 'Going back was practised on staging', items: ['GO-1A-12'], signers: [] },
  { must: 'Support and alerts reach a named person', items: ['GO-1A-10', 'GO-1A-16'], signers: [] },
  {
    must: 'The Board, or the person it names in writing, decides',
    items: ['GO-1A-01', 'GO-1A-03', 'GO-1A-17', 'GO-1B-01', 'GO-1B-02'],
    signers: ['Board, or the person it names in writing'],
  },
];

export function writeDecision(facts: Record<Release, Facts>): string {
  const releases = ['1A', '1B'] as const;
  const items = releases.flatMap((release) => [...checklists[release].items]);
  const people = releases.flatMap((release) =>
    checklists[release].signOffs.map((one: SignOff) => ({ ...one, release })),
  );
  const answers = releases.map(
    (release) =>
      [
        release,
        decide([...checklists[release].items], checklists[release].signOffs, facts[release]),
      ] as const,
  );
  const held = answers.filter(([, answer]) => answer === 'No-go').map(([release]) => release);
  const open = defects.filter((one) => one.fix === null);
  return `${[
    '# Formal go or no-go',
    'Made by `npm run readiness`. Do not edit it by hand: change the files in `tests/release` and run the command again.',
    answers.map(([release, answer]) => `**Release ${release}: ${answer}.**`).join(' '),
    held.length
      ? `**Release ${held.join(' and ')} ${held.length > 1 ? 'are' : 'is'} held.** Nobody of ICF Nigeria has decided this. It is held because the conditions are not met, and stays held until the Board, or the person it names in writing, decides otherwise.`
      : 'Every condition is met and signed. **This is still not permission to deploy, load real records, invite members or open payments.** Each needs its own written approval: see the [launch checklist](release-launch-checklist.md).',
    'Details: [Release 1A](release-1a-readiness.md), [Release 1B](release-1b-readiness.md), [each step of the move](cutover-readiness.md), [comparison with the proposal](release-comparison.md).',
    '## Conditions',
    table(
      ['Condition', 'State', 'What the checklists say', 'Signed by'],
      conditions.map((one) => {
        const its = one.items.map((id) => items.find((item) => item.id === id)!);
        const signs = people.filter((person) => one.signers.includes(person.role));
        const met =
          its.every((item) => item.state === 'Met') && signs.every((person) => person.signed);
        return [
          one.must,
          met ? 'Met' : '**Open**',
          its.map((item) => `${item.id}: ${item.state.toLowerCase()}`).join(', '),
          signs
            .map(
              (person) =>
                `${person.role} (${person.release}): ${person.signed?.on ?? 'not signed'}`,
            )
            .join('. ') || 'No signature of its own',
        ];
      }),
    ),
    '## Open defects',
    'None of them blocks a release by the [severities](uat.md) that the product lead uses. **A major one needs the written agreement of its owner and the technical reviewer.** For DEF-39-01 we ask the Board as well, because members can stay locked out.',
    table(
      ['ID', 'Severity', 'Problem', 'Risk accepted by'],
      open.map((one) => [
        one.id,
        one.severity,
        one.problem,
        one.severity === 'Minor' ? 'Not needed' : 'Nobody yet',
      ]),
    ),
    'Six more risks wait for the technical reviewer: P34-R1 to P34-R6 in the [security review](security-review-p34.md).',
    '## Who signs what',
    'One page for each person is in the [sign-off pack](release-sign-off.md). Signed papers stay outside this project. Here we note only the day and where the paper is kept.',
    table(
      ['Release', 'Who', 'Confirms', 'Signed on', 'Kept'],
      people.map((one) => [
        one.release,
        one.role,
        one.confirms,
        one.signed?.on ?? 'Not signed',
        one.signed?.kept ?? '',
      ]),
    ),
  ].join('\n\n')}\n`;
}
