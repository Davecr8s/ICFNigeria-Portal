import type { Case } from './cases';
import { data, e2e } from './files';

type Tests = Case['tests'];
/** One protected area as four kinds of person. Words instead of tests say why that kind does not exist there. */
export type AccessCheck = {
  area: string;
  visitor: Tests;
  role: Tests;
  owner: Tests | string;
  right: Tests;
};

const pages: Tests = [[e2e('portal'), 'visitors are refused every protected page']];
const downloads: Tests = [
  [e2e('portal'), 'every download answers only the right roles, and sends everyone else away'],
];

export const accessChecks: AccessCheck[] = [
  {
    area: 'Applications',
    visitor: [
      ...pages,
      [e2e('application'), 'a copied request does nothing for a visitor, a member or staff'],
    ],
    role: [[data('applications'), 'refuses every other role each command, whatever two-step says']],
    owner: [[data('applications'), 'shows each applicant only their own application']],
    right: [
      [
        e2e('application'),
        'a person applies on a phone: starts, leaves, resumes, sends once and follows it',
      ],
    ],
  },
  {
    area: 'Review of applications',
    visitor: pages,
    role: [
      [
        data('review'),
        'allows support to prepare but never to decide, and refuses every other role',
      ],
    ],
    owner: [
      [data('review'), 'keeps people away from their own application, whatever roles they hold'],
    ],
    right: [
      [e2e('review'), 'Membership asks, the applicant replies, and only the Director approves'],
    ],
  },
  {
    area: 'Member records and protected edits',
    visitor: [...pages, ...downloads],
    role: [[data('identity'), 'refuses every other role, for every command and query']],
    owner: [
      [
        data('identity'),
        'keeps approval away from the person who asked, the member, and an old confirmation',
      ],
    ],
    right: [
      [
        e2e('identity'),
        'a member corrects their Global ID, the Director approves, and the Chapter ID stays',
      ],
    ],
  },
  {
    area: 'Profile, directory and photos',
    visitor: [
      [e2e('directory'), 'visitors, staff and members out of date cannot search or see a photo'],
    ],
    role: [[data('directory'), 'refuses every other role, and members who are not current']],
    owner: [[data('directory'), 'must be the member’s own headshot, used once and not refused']],
    right: [
      [
        e2e('directory'),
        'a member completes their profile, adds a photo and is found by another member',
      ],
    ],
  },
  {
    area: 'Imports, earlier payments and the January register',
    visitor: [
      ...pages,
      [e2e('imports'), 'the log address refuses visitors, other sites and wrong roles'],
    ],
    role: [
      [
        data('imports'),
        'is closed to every other role and to a session without two-step verification',
      ],
      [data('register'), 'lets every other role neither look, ask nor approve'],
    ],
    owner: [
      [data('history'), 'lets nobody else in: every role, and the person who added the file'],
    ],
    right: [
      [
        e2e('history'),
        'the January register is added once, after two directors who added no sheet approve it',
      ],
    ],
  },
  {
    area: 'Fees and invoices',
    visitor: [...pages, ...downloads],
    role: [
      [data('invoicing'), 'is checked again by every command and list, for every role'],
      [e2e('invoicing'), 'a request to issue, sent by anyone else, is refused'],
    ],
    owner: [
      [
        data('invoicing'),
        'shows people their own invoices only, and nothing to those whose membership ended',
      ],
    ],
    right: [
      [
        e2e('invoicing'),
        'Finance prepares fees, the President approves, and a member sees an invoice',
      ],
    ],
  },
  {
    area: 'Online payments and receipts',
    visitor: pages,
    role: [
      [data('payments'), 'is its owner, and Finance without being able to change it'],
      [
        data('posting'),
        'is only for the Finance Director, with a reason, and never for a held amount',
      ],
    ],
    owner: [
      [
        data('payments'),
        'is only for the person the invoice is for, and only for what is still owed',
      ],
      [
        data('reconciliation'),
        'open for the beneficiary and the Finance Director only, and each opening is recorded',
      ],
    ],
    right: [[e2e('payments'), 'a member pays online, and only the provider can confirm it']],
  },
  {
    area: 'Renewals',
    visitor: [[e2e('renewals'), 'the unpaid list is refused to everyone else and to other sites']],
    role: [[data('renewals'), 'allows each step only to its own roles']],
    owner: [[data('renewals'), 'shows and confirms only the signed-in member, whatever is sent']],
    right: [
      [
        e2e('renewals'),
        'an existing member claims their record, renews, pays and keeps the Chapter ID',
      ],
    ],
  },
  {
    area: 'Corrections and refunds',
    visitor: pages,
    role: [
      [data('corrections'), 'is only Finance and the approver, for every function'],
      [e2e('corrections'), 'the approver page and accounts are refused to others'],
    ],
    owner: [
      [data('corrections'), 'shows a person only their own history, and nothing once suspended'],
    ],
    right: [
      [e2e('corrections'), 'parts, a refund and money that does not agree go through two people'],
    ],
  },
  {
    area: 'Bank transfers and reconciliation',
    visitor: [...pages, ...downloads],
    role: [
      [data('transfers'), '* answers only the right roles'],
      [data('reconciliation'), 'refuses every command and list to every other role'],
    ],
    owner: [
      [data('transfers'), 'refuses the person who proposed, and anybody whose own invoice it is'],
      [
        data('reconciliation'),
        'is closed to the person whose payment it is about, in the portal and in the database',
      ],
    ],
    right: [
      [
        e2e('transfers'),
        'one company transfer for two members goes from the statement to two receipts',
      ],
    ],
  },
  {
    area: 'Private files',
    visitor: [
      [
        e2e('files'),
        'the upload address refuses visitors, other sites, wrong roles and enormous files',
      ],
    ],
    role: [[data('files'), 'is closed to every role that may not add that kind']],
    owner: [[data('files'), '*: only its owner and the staff who need it']],
    right: [
      [e2e('files'), 'a file is checked, downloaded by its owner only, and announced in Messages'],
    ],
  },
  {
    area: 'Events, attendance and Zoom',
    visitor: [
      [e2e('events'), 'requests from other sites, made-up links and closed events are refused'],
      [e2e('attendance'), 'attendance and Zoom are closed to everyone outside Education'],
    ],
    role: [
      [data('events'), 'is closed to everyone but the Membership Director and those who step in'],
      [data('attendance'), 'is only for Education'],
    ],
    owner: [
      [
        data('events'),
        'is refused to anyone who had a hand in the event, also through another role',
      ],
      [
        data('events'),
        'is not possible on a draft, for another person, or once the event has started',
      ],
    ],
    right: [
      [e2e('events'), 'an event goes from draft to approval, places, a new time and cancellation'],
    ],
  },
  {
    area: 'Certificates',
    visitor: [[e2e('certificates'), 'visitors and other roles are refused']],
    role: [[data('certificates'), 'refuses every command and list to every other role']],
    owner: [
      [data('certificates'), 'lets a current member open their own valid file, and nobody else'],
    ],
    right: [
      [e2e('certificates'), 'an approved list becomes certificates that only their owners open'],
    ],
  },
  {
    area: 'Minutes and decisions',
    visitor: [...pages, ...downloads],
    role: [[data('minutes'), 'is refused to everyone who is not named, for every call']],
    owner: [
      [
        data('minutes'),
        'are approved by the President, with a recent confirmation, and never by their writer',
      ],
    ],
    right: [
      [
        e2e('minutes'),
        'minutes go from the Secretary to the President to the Board, and to nobody else',
      ],
    ],
  },
  {
    area: 'Notices and resources',
    visitor: pages,
    role: [
      [data('notices'), 'may be written and answered only by the offices for it'],
      [data('notices'), 'open only to the offices for them'],
    ],
    owner: [
      [data('notices'), 'is read by the person who got it and nobody else'],
      [data('notices'), 'is never approved by somebody who worked on it'],
    ],
    right: [
      [
        e2e('notices'),
        'a notice is written, approved by somebody else and read by a member after signing in',
      ],
    ],
  },
  {
    area: 'Staff access, handovers and support',
    visitor: pages,
    role: [
      [data('access'), 'is refused to every role except the two officers'],
      [data('handovers'), 'is any two of the three offices, and nobody else'],
      [
        data('handovers'),
        'is refused to everybody else, for an own record, and without an exact match',
      ],
    ],
    owner: [
      [data('handovers'), 'never includes the person who leaves or the person who comes in'],
      [data('access'), 'refuses your own access, repeated requests and unsafe input'],
    ],
    right: [
      [e2e('account'), 'two officers give access, one removes it, and the open browser is refused'],
      [
        e2e('handovers'),
        'a Secretary hands over, and the old page, session and link stop working at once',
      ],
    ],
  },
  {
    area: 'Figures, trace and background jobs',
    visitor: pages,
    role: [
      [data('dashboards'), 'is read only by the roles that may, whatever a page shows'],
      [
        data('access'),
        'shows everything to the President, technical events to IT, and nothing to others',
      ],
    ],
    owner: 'These hold no record of one person’s own',
    right: [
      [
        e2e('dashboards'),
        'on a phone, Finance goes from a figure to the invoices behind it and downloads them',
      ],
      [e2e('files'), 'Background jobs shows the super admin counts, never people'],
    ],
  },
];
