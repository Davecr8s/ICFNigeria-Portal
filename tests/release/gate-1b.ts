import type { Item, SignOff } from './gate';

/** What must be true before Release 1B may be offered: learning, certificates and governance (P36). See gate.ts. */
export const items1B: Item[] = [
  {
    id: 'GO-1B-01',
    area: 'Release 1A',
    must: 'Release 1A is live, accepted and stable, because 1B uses its members, roles and files',
    state: 'Not started',
    shown: 'Release 1A is a no-go',
    missing: 'Everything in the checklist of Release 1A',
    who: 'Board, or the person it names in writing',
    decisions: ['D26'],
    requirements: [],
    evidence: ['docs/release-1a-readiness.md'],
  },
  {
    id: 'GO-1B-02',
    area: 'Requirements',
    must: 'Each requirement of Release 1B has passed its acceptance test',
    state: 'Partly met',
    shown:
      'Each one is built and has a case that the developer performed with invented data. No owner has performed one',
    missing: 'The owners perform the acceptance tests on a staging copy and sign the results',
    who: 'Education Director, Secretary and President',
    decisions: ['D16'],
    requirements: 'all',
    evidence: ['docs/traceability.csv', 'docs/uat-register.md'],
  },
  {
    id: 'GO-1B-03',
    area: 'Events',
    must: 'Who approves events, what the public sees, who may register and how many are confirmed in writing',
    state: 'Partly met',
    shown:
      'The Board said that the Membership Director approves, that other directors may stand in, and that places are limited. The portal follows this',
    missing: 'The written confirmation',
    who: 'Board',
    decisions: ['D12'],
    requirements: ['EDU-01', 'EDU-02', 'EDU-03'],
    evidence: ['docs/decisions/0028-events.md', 'tests/integration/events.test.ts'],
  },
  {
    id: 'GO-1B-04',
    area: 'Attendance and Zoom',
    must: 'One real attendance report was read, and what the Zoom account supports is known',
    state: 'Not started',
    shown:
      'Files work without Zoom. Everything about Zoom was tried with a practice Zoom that can fail, refuse or answer too late',
    missing: 'The owner of the account, its licence, and an anonymous sample of a report',
    who: 'Education Director and the owner of the Zoom account',
    decisions: ['D13'],
    requirements: ['EDU-04', 'EDU-05', 'EDU-06'],
    evidence: ['docs/zoom.md', 'docs/decisions/0029-zoom-and-attendance.md'],
  },
  {
    id: 'GO-1B-05',
    area: 'Certificates',
    must: 'The minimum attendance, the words, the signatories and any credit are approved in writing',
    state: 'Not met',
    shown:
      'The portal has a place for each rule, needs two people for each, and never prints credit by itself',
    missing: 'Every one of these rules, and permission to use the logo and signatures',
    who: 'Education Director and Board',
    decisions: ['D11', 'D22', 'D33'],
    requirements: ['EDU-07', 'EDU-08', 'EDU-09', 'EDU-11'],
    evidence: ['docs/decisions/0030-who-qualifies.md', 'docs/decisions/0031-certificates.md'],
  },
  {
    id: 'GO-1B-06',
    area: 'Reports',
    must: 'The Education Director agrees how each figure is counted, with one realistic webinar',
    state: 'Partly met',
    shown:
      'One invented webinar was followed from registration to a corrected certificate, and every report agreed',
    missing: 'The review by the Education Director',
    who: 'Education Director',
    decisions: ['D16'],
    requirements: ['EDU-10', 'GOV-02'],
    evidence: ['docs/decisions/0032-education-reports.md', 'tests/integration/webinar.test.ts'],
  },
  {
    id: 'GO-1B-07',
    area: 'Minutes and decisions',
    must: 'Who approves and reads minutes, and how long they are kept, is approved in writing',
    state: 'Not met',
    shown:
      'Drafted and tested: every version is kept, and only the Board reads what was opened to it',
    missing: 'The written answers, and how decisions of the Board are recorded',
    who: 'Board and Secretary',
    decisions: ['D10', 'D14'],
    requirements: ['GOV-03', 'GOV-04'],
    evidence: [
      'docs/decisions/0033-minutes-and-decisions.md',
      'docs/decisions/0034-minutes-stand-ins.md',
    ],
  },
  {
    id: 'GO-1B-08',
    area: 'Leadership handover',
    must: 'Who agrees to a handover is ratified, and one was practised with the real officers',
    state: 'Partly met',
    shown:
      'A handover with invented people ended the old session at once, moved the open cases and kept the history',
    missing: 'Ratification of the role matrix, and the practice',
    who: 'President and Secretary',
    decisions: ['D15'],
    requirements: ['GOV-06'],
    evidence: ['docs/decisions/0035-leadership-handover.md', 'tests/e2e/handovers.spec.ts'],
  },
  {
    id: 'GO-1B-09',
    area: 'Notices and resources',
    must: 'The resources, who may use them, and the notices to members are approved',
    state: 'Not met',
    shown: 'Both were tested. A server rehearses notices but cannot send one',
    missing:
      'The list of resources, an email service, and a decision about messages that members may refuse',
    who: 'Membership Director and Board',
    decisions: ['D18', 'D23', 'D24'],
    requirements: ['MEM-19'],
    evidence: ['docs/decisions/0036-board-totals-notices-and-resources.md'],
  },
  {
    id: 'GO-1B-10',
    area: 'Security and privacy',
    must: 'An independent person reviewed the parts of 1B, and the privacy lead approved their data',
    state: 'Not met',
    shown:
      'The developer reviewed them at P34. Attendance, certificates and minutes are in the privacy draft',
    missing: 'Both reviews, by people who did not build the portal',
    who: 'IT reviewer and the privacy lead',
    decisions: ['D16', 'D21'],
    requirements: [],
    evidence: ['docs/security-review-p34.md', 'docs/privacy.md'],
  },
];

export const signOffs1B: SignOff[] = [
  {
    role: 'Education Director',
    confirms: 'Events, attendance, who qualifies, certificates and reports',
    signed: null,
  },
  {
    role: 'Approvers of certificates, once ratified (D11)',
    confirms: 'Who may approve a list, the words and the signatories',
    signed: null,
  },
  {
    role: 'President',
    confirms: 'Minutes, decisions, handovers and notices',
    signed: null,
  },
  {
    role: 'Secretary',
    confirms: 'Minutes, decisions, handovers and notices',
    signed: null,
  },
  {
    role: 'Technical reviewer, independent of the developer',
    confirms: 'Security, private files, background work and Zoom',
    signed: null,
  },
  {
    role: 'Board, or the person it names in writing',
    confirms: 'The policies, the remaining risks, and the decision to release',
    signed: null,
  },
];
