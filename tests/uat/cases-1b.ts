import type { Case } from './cases';
import { data, e2e, unit } from './files';

/** The acceptance cases of Release 1B: learning, certificates and governance. See cases.ts. */
export const cases1B: Case[] = [
  {
    id: 'UAT-1B-01',
    area: 'Events',
    title: 'An event is prepared, approved and shown to the right people',
    owner: 'Education Director',
    requirements: ['EDU-01', 'EDU-02'],
    steps: [
      'Prepare an event as the Education team, and send it for approval',
      'Look for it as a visitor and as a member, before and after the approval',
      'Read its time in another time zone',
    ],
    expected:
      'Nobody sees it before the approval. Then only its audience does, with the right hour',
    observed:
      'It was hidden until the approval, and the hours were right around a change of the clocks',
    tests: [
      [e2e('events'), 'an event goes from draft to approval, places, a new time and cancellation'],
      [
        e2e('events'),
        'an event for members stays hidden from visitors, and its drafter cannot decide',
      ],
      [data('events'), 'by the Membership Director publishes the event as it was sent'],
      [data('events'), 'follows its approved audience'],
      [unit('events'), 'shows the right hour elsewhere before and after the clocks change'],
    ],
  },
  {
    id: 'UAT-1B-02',
    area: 'Events',
    title: 'Members and guests take a place once',
    owner: 'Education Director',
    requirements: ['EDU-03'],
    steps: [
      'Take the same place twice, and the last place at the same moment as somebody else',
      'Ask for a place as a guest',
    ],
    expected:
      'One place for each person, with one confirmation. A guest confirms by email and gets no member record',
    observed: 'One place each. The guest had to confirm, and no member record was made',
    tests: [
      [data('events'), 'is given once, with a confirmation, and can be given up and taken again'],
      [data('events'), 'goes to one person when two ask for the last one'],
      [data('events'), 'counts only after the emailed link, and makes no member record'],
    ],
  },
  {
    id: 'UAT-1B-03',
    area: 'Zoom',
    title: 'Zoom fails, refuses or is off, and nobody loses a place',
    owner: 'Education Director',
    requirements: ['EDU-04'],
    steps: [
      'Let Zoom fail, refuse and answer too late',
      'Switch Zoom off, as for an account that does not support it',
    ],
    expected:
      'The failure is shown and can be tried again without a second registration. With Zoom off everything else works',
    observed:
      'Failures were shown and tried again, with one registration each. With Zoom off nothing was asked of it',
    pictures: ['zoom-failure'],
    tests: [
      [e2e('attendance'), 'Zoom follows an event, and a failure is seen and tried again'],
      [data('zoom'), 'reaches Zoom once, also when the job runs twice at the same moment'],
      [data('zoom'), 'is not sent twice when the answer was lost'],
      [data('zoom'), 'never depends on Zoom, and fails in sight after three tries'],
      [data('zoom'), 'fails at once when Zoom refuses, and after three requests in a day'],
      [data('zoom'), 'is not asked for while Zoom is off, for a draft or without a kind'],
      [data('zoom'), 'waits quietly while Zoom is off, and is queued again once it is on'],
    ],
  },
  {
    id: 'UAT-1B-04',
    area: 'Zoom',
    title: 'The real Zoom account of ICF Nigeria is used',
    owner: 'Education Director',
    requirements: ['EDU-04', 'EDU-05'],
    steps: ['Make a session, register somebody and read the attendance report'],
    expected: 'The same results as with the practice Zoom',
    tests: [],
    blocked:
      'What the account supports, and a real report, are not known (D13). The adapter to Zoom is not built',
    acts: 'Education Director and the owner of the Zoom account',
  },
  {
    id: 'UAT-1B-05',
    area: 'Attendance',
    title: 'An attendance report is added from a file, once',
    owner: 'Education Director',
    requirements: ['EDU-05'],
    steps: ['Add a report with Zoom switched off', 'Add the same file again, then a corrected one'],
    expected: 'Added once. The corrected one replaces it, and both stay',
    observed: 'Added once. The first version stayed readable',
    pictures: ['attendance-replaced'],
    tests: [
      [e2e('attendance'), 'a report is tried, corrected, added and later replaced'],
      [
        data('attendance'),
        'cannot be added twice, not even at the same moment or to another event',
      ],
      [data('attendance'), 'makes a corrected file the next version, and keeps the earlier one'],
    ],
  },
  {
    id: 'UAT-1B-06',
    area: 'Attendance',
    title: 'Repeated joins are combined fairly, and unknown people wait',
    owner: 'Education Director',
    requirements: ['EDU-06'],
    steps: ['Read a report with overlapping joins and an unknown address'],
    expected: 'No minute counts twice. The unknown person waits for somebody to look',
    observed: 'No minute counted twice, and the unknown person waited',
    tests: [
      [unit('eligibility'), 'counts an overlap once'],
      [unit('eligibility'), 'does not count the time between two joins'],
      [unit('eligibility'), 'leaves an exact repeat to a person'],
      [
        unit('eligibility'),
        'only suggests by name or another address, and never a cancelled place',
      ],
      [data('eligibility'), 'can be corrected, and every answer stays'],
    ],
  },
  {
    id: 'UAT-1B-07',
    area: 'Eligibility',
    title: 'Only people who attended, or have an approved exception, qualify',
    owner: 'Education Director',
    requirements: ['EDU-07'],
    steps: [
      'Judge a list with present, late and absent people, and one exception',
      'Send it, and approve it as somebody else',
    ],
    expected: 'Registered and absent never qualifies. Nothing is issued before the approval',
    observed: 'Absent people never qualified, and nothing was issued before the approval',
    pictures: ['list-to-approve'],
    tests: [
      [
        e2e('eligibility'),
        'attendance becomes an approved list, and registration alone does not qualify',
      ],
      [
        data('eligibility'),
        'goes from a mixed report to an approved list, and registration alone never qualifies',
      ],
      [data('eligibility'), 'is not decided by anyone who had a hand in it or is on it'],
      [unit('eligibility'), 'never lets a registration alone qualify, also not by exception'],
      [unit('eligibility'), 'puts the boundary exactly on the minimum'],
      [
        data('certificates'),
        'makes nothing while a list waits, is returned, or was withdrawn from the approver',
      ],
    ],
  },
  {
    id: 'UAT-1B-08',
    area: 'Certificates',
    title: 'One event goes from registration to certificates and a correction',
    owner: 'Education Director',
    requirements: ['EDU-08', 'EDU-09', 'EDU-10'],
    steps: [
      'Follow one webinar with repeated, late, absent and unknown people',
      'Repeat the job that makes the certificates',
      'Correct a name',
    ],
    expected:
      'One certificate for each person who qualified. The corrected one names the old one, which shows as replaced. The reports agree',
    observed: 'One each. The old one showed as replaced, and the reports agreed at every step',
    pictures: ['certificate-replaced', 'certificates-of-an-event'],
    tests: [
      [data('webinar'), 'gives reports that match the raw records at every step'],
      [e2e('certificates'), 'an approved list becomes certificates that only their owners open'],
      [
        data('certificates'),
        'gives each listed person one certificate that matches them, the event and a number',
      ],
      [data('certificates'), 'leaves one PDF and one message, however often and however many run'],
      [data('certificates'), 'replaces a certificate with a new one, linked both ways'],
      [data('certificates'), 'withdraws a certificate and puts nothing in its place'],
    ],
  },
  {
    id: 'UAT-1B-09',
    area: 'Certificates',
    title: 'A certificate opens only for its owner',
    owner: 'Education Director',
    requirements: ['EDU-08'],
    steps: [
      'Open it as another member, a visitor and each staff role',
      'Use the private link of a guest for another certificate',
    ],
    expected: 'Refused to everyone else',
    observed: 'Everyone else was refused',
    tests: [
      [data('certificates'), 'lets a current member open their own valid file, and nobody else'],
      [
        data('certificates'),
        'gives a guest their own certificate by their private link, and no other',
      ],
      [data('certificates'), 'refuses every command and list to every other role'],
      [e2e('certificates'), 'visitors and other roles are refused'],
    ],
  },
  {
    id: 'UAT-1B-10',
    area: 'Certificates',
    title: 'Credit is never promised by the portal itself',
    owner: 'Education Director',
    requirements: ['EDU-11'],
    steps: [
      'Make a certificate without credit, and one with credit that was entered with proof',
      'Try to put credit into the words of an event or a design',
    ],
    expected: 'Credit is printed only as the Education Director entered it and the approver saw it',
    observed: 'It was printed only then',
    tests: [
      [
        data('certificates'),
        'is printed only as the Education Director entered it and the approver saw it',
      ],
      [
        data('certificates'),
        'is refused from anyone else, in part, without proof, or while it is closed',
      ],
      [
        data('certificates'),
        'may not promise credit, print an unknown letter or name half a signatory',
      ],
      [
        data('events'),
        'can stay unfinished, but is sent only when it is whole, ahead and free of credit claims',
      ],
    ],
  },
  {
    id: 'UAT-1B-11',
    area: 'Reports',
    title: 'The reports of Education and the figures of the Board agree',
    owner: 'Education Director',
    requirements: ['EDU-10', 'GOV-02'],
    steps: [
      'Compare each total with its people',
      'Compare the Board page for the same days',
      'Take the file as the team, then as the director',
    ],
    expected:
      'All agree. Registered people are never counted as present. Only the director gets the file',
    observed: 'All agreed, and the team was refused',
    pictures: ['education-report'],
    tests: [
      [
        e2e('education-reports'),
        'Education goes from a total to the people behind it, and only the director takes a file',
      ],
      [
        data('webinar'),
        'refuses every other role, and every export without the right person, reason and confirmation',
      ],
      [unit('education-reports'), 'never takes a place for attendance'],
      [data('notices'), 'equal a count by hand, and are closed with their part'],
    ],
  },
  {
    id: 'UAT-1B-12',
    area: 'Minutes',
    title: 'Minutes go from the Secretary to the Board, and to nobody else',
    owner: 'Secretary',
    requirements: ['GOV-03'],
    steps: [
      'Write, send and approve minutes, then open them to the Board',
      'Use the direct address of the file as a member',
      'Let the Membership Director stand in for the President',
    ],
    expected:
      'The Board reads the approved version only. The member is refused. Earlier versions stay',
    observed: 'The Board read the approved version only, and the member was refused',
    pictures: ['minutes-for-the-board'],
    tests: [
      [
        e2e('minutes'),
        'minutes go from the Secretary to the President to the Board, and to nobody else',
      ],
      [e2e('minutes'), 'the Membership Director approves minutes while the President is away'],
      [data('minutes'), 'go from a draft to approved minutes, and keep every version and answer'],
      [data('minutes'), 'is refused to everyone who is not named, for every call'],
      [data('minutes'), 'never holds a trace of anything else, also in a search'],
    ],
  },
  {
    id: 'UAT-1B-13',
    area: 'Decisions',
    title: 'The decision register shows a decision without the private evidence',
    owner: 'Secretary',
    requirements: ['GOV-04'],
    steps: [
      'Record a decision from approved minutes, and change it',
      'Join it to an approval in the portal',
    ],
    expected: 'Day, owner, status and version are shown. Names, reasons and evidence are not',
    observed: 'No name, reason or evidence was shown',
    tests: [
      [data('minutes'), 'come from approved minutes only, and keep their versions'],
      [
        data('minutes'),
        'are joined to an approval, and its staff read no more than the number, day, status and note',
      ],
      [data('minutes'), 'lists approvals of the portal without a name, a reason or evidence'],
      [data('minutes'), 'is for the Secretary, needs a reason and a confirmation, and is recorded'],
    ],
  },
  {
    id: 'UAT-1B-14',
    area: 'Handover',
    title: 'An officer hands over, and the old session stops at once',
    owner: 'Secretary',
    requirements: ['GOV-06', 'GOV-05'],
    steps: [
      'Hand over the office of Secretary with a browser still open',
      'Look for the open cases and the history',
    ],
    expected:
      'The next click is refused. Open cases move. What the old officer did keeps their name',
    observed: 'The next click was refused, the cases moved, and the history kept its names',
    pictures: ['handover-done'],
    tests: [
      [
        e2e('handovers'),
        'a Secretary hands over, and the old page, session and link stop working at once',
      ],
      [
        data('handovers'),
        'waits for approval, then ends the old role, starts the new one and moves the cases in one step',
      ],
      [data('handovers'), 'is any two of the three offices, and nobody else'],
      [data('handovers'), 'never includes the person who leaves or the person who comes in'],
      [data('handovers'), 'a changed, deleted or half-done handover'],
    ],
  },
  {
    id: 'UAT-1B-15',
    area: 'Notices',
    title: 'A notice reaches each member once, after somebody else approved it',
    owner: 'Secretary',
    requirements: ['GOV-02', 'MEM-19'],
    steps: [
      'Write a notice, approve it as another officer, and let two workers send it',
      'Stop the worker halfway',
    ],
    expected: 'Each person gets it once. Nobody can approve their own',
    observed: 'Each got it once, also after the stop',
    pictures: ['notice-read'],
    tests: [
      [
        e2e('notices'),
        'a notice is written, approved by somebody else and read by a member after signing in',
      ],
      [
        data('notices'),
        'goes from words to approval to each person once, and says only that it waits',
      ],
      [data('notices'), 'is never approved by somebody who worked on it'],
      [data('notices'), 'is not sent twice in the same words, also when two people try together'],
      [data('notices'), 'is sent once by two workers, and a stop halfway leaves nothing behind'],
    ],
  },
  {
    id: 'UAT-1B-16',
    area: 'Resources',
    title: 'Current members open a resource, and nobody else',
    owner: 'Membership Director',
    requirements: ['MEM-19'],
    steps: [
      'Publish a resource after approval',
      'Open it as a current member, a lapsed member and a visitor',
    ],
    expected: 'Only the current member can open it',
    observed: 'Only the current member could',
    tests: [
      [
        e2e('notices'),
        'a resource reaches current members after approval and is gone once removed',
      ],
      [data('notices'), 'are seen by current members only after somebody else approved them'],
      [data('notices'), 'close the document together with the entry'],
    ],
  },
  {
    id: 'UAT-1B-17',
    area: 'Events',
    title: 'The rules for events, attendance and certificates are the approved ones',
    owner: 'Education Director',
    requirements: ['EDU-01', 'EDU-02', 'EDU-03', 'EDU-07', 'EDU-08', 'EDU-09', 'EDU-11'],
    steps: ['Compare the portal with the written rules'],
    expected: 'They are the same',
    tests: [],
    blocked:
      'The written rules for events (D12), the minimum attendance and the words, signatories and credit of certificates (D11, D22) are missing. The tests use invented ones',
    acts: 'Education Director and the Board',
  },
  {
    id: 'UAT-1B-18',
    area: 'Governance',
    title: 'Who reads minutes, who agrees to a handover and which resources are open is approved',
    owner: 'Secretary',
    requirements: ['GOV-03', 'GOV-04', 'GOV-06', 'MEM-19'],
    steps: ['Compare the portal with the written decisions'],
    expected: 'They are the same',
    tests: [],
    blocked:
      'The written decisions are missing (D10, D14, D15, D23). The portal uses the drafts that the product lead gave',
    acts: 'Board, President and Secretary',
  },
  {
    id: 'UAT-1B-19',
    area: 'Acceptance',
    title: 'The owners of Release 1B perform the cases and sign',
    owner: 'Education Director',
    requirements: ['EDU-10', 'GOV-03', 'GOV-06'],
    steps: [
      'Perform the cases of your department on staging, with one realistic webinar',
      'Sign the result',
    ],
    expected: 'Education, the Secretary and the President have signed',
    tests: [],
    person:
      'Nobody but the developer has performed a case. The owners are not confirmed (D16), and there is no staging server (D17)',
    acts: 'Education Director, Secretary and President',
  },
];
