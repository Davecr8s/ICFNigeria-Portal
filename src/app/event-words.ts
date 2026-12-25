import type {
  EventProblem,
  EventState,
  MatchProblem,
  OwnCertificate,
  OwnPastEvent,
  PracticeAnswer,
  PublicEvent,
  RequestState,
  Result,
  ReportState,
  RowProblem,
  TaskKind,
  ZoomTask,
} from '@/modules/education';
import type { Tone } from '@/ui/status';

export const eventProblems: Record<EventProblem, string> = {
  not_allowed: 'You cannot do this.',
  closed: 'Events are not open yet.',
  confirmation_needed: 'Confirm that it is you, then try again.',
  invalid_input: 'Check what you filled in. Something is missing, too short or too long.',
  invalid_time: 'Check the times. The end must be after the start.',
  invalid_link:
    'Use the https link that participants get, not the link of the host. Leave host keys and passwords out of the note.',
  not_found: 'This event was not found.',
  not_open: 'This is not possible any more. Load the page again to see how it stands.',
  changed: 'This changed after you opened the page. Load it again and read it before you decide.',
  incomplete: 'Something is still missing.',
  in_past: 'The start is in the past.',
  credit_words:
    'Take out the words about CCE or credit. The portal may not promise learning credit until ICF Nigeria authorises the wording.',
  file_not_ready: 'The file is still being checked, or was refused.',
  own_request: 'You had a part in this, so someone else must decide.',
  reason_away: 'Say why you stand in for the Membership Director.',
  nothing_new: 'Nothing is different from what is there now.',
  change_open: 'Another change is waiting for approval. Withdraw it first.',
  too_few_places: 'More people have a place already than that number.',
  full: 'This event is full.',
  started: 'This event has started, so places can no longer change.',
  members_only: 'Only members can register for this event.',
  already_guest: 'This email address already has a place on this event.',
  too_many: 'Too many attempts. Try again in an hour.',
  link_expired: 'This link does not work any more. Ask for a place again.',
  attendance_closed: 'Attendance reports are closed.',
  zoom_off: 'The connection to Zoom is switched off.',
  session_used: 'Another event already has this Zoom number.',
  not_started: 'Attendance can be added once an approved event has begun.',
  unreadable_file:
    'This file cannot be read as a table. Check the row with the headings, or save it again as "CSV UTF-8".',
  columns:
    'Choose the join time, the leave time and at least a name, an email or a registrant number. Use each column once.',
  no_rows: 'No row can be read with these choices.',
  same_file: 'This exact file was added before. Nothing was changed.',
  reason_left_out: 'Say why the rows that cannot be read may stay out.',
  reason_replace: 'Say why this file replaces the earlier one.',
  times_unsure:
    'Most of these times are not at the time of the event. Check the time zone and the order of day and month, or confirm that they are right.',
  already_judged:
    'A list of results was already sent for this event. Withdraw it first. Once it is approved, nothing under it can change.',
  eligibility_closed: 'Deciding who qualifies is closed.',
  no_report: 'This event has no attendance report yet.',
  no_rule: 'This event has no approved attendance rule.',
  no_attendance: 'No attendance was found for this person, so there can be no exception.',
  own_attendance: 'This is your own attendance, so a colleague must do it.',
  rows_open: 'Some rows still wait for an answer. Settle them first.',
  not_over: 'The event is not over yet.',
  nobody: 'Nobody qualifies, so there is nothing to send.',
  certificates_closed: 'Certificates are closed.',
  credit_closed: 'Certificates cannot name credit at the moment.',
  no_design: 'Choose an approved certificate design.',
  letters:
    'This has a letter that the certificate cannot print. Use letters as in English, Yoruba, Igbo, Hausa or another European language.',
  own_certificate: 'This is your own certificate, so a colleague must do it.',
};

export const eventStateNames: Record<EventState, string> = {
  draft: 'Draft',
  waiting: 'Waiting for approval',
  published: 'Published',
  ended: 'Ended',
  cancelled: 'Cancelled',
};
export const eventStateTones: Record<EventState, Tone> = {
  draft: 'neutral',
  waiting: 'warning',
  published: 'success',
  ended: 'neutral',
  cancelled: 'danger',
};

export const placeNames: Record<PublicEvent['state'], string> = {
  open: 'Places available',
  full: 'Full',
  started: 'Started',
  ended: 'Ended',
  cancelled: 'Cancelled',
};
export const placeTones: Record<PublicEvent['state'], Tone> = {
  open: 'success',
  full: 'warning',
  started: 'info',
  ended: 'neutral',
  cancelled: 'danger',
};

export const audienceOf = (row: { visibility: string | null; guestsAllowed: boolean }) =>
  row.visibility === 'public'
    ? row.guestsAllowed
      ? 'public_and_guests'
      : 'public'
    : row.visibility;
export const audienceNames = {
  members: 'Current members only',
  public: 'Everyone can see it, only members can register',
  public_and_guests: 'Everyone can see it and register',
} as const;
export const audienceWords = (row: { visibility: string | null; guestsAllowed: boolean }) =>
  audienceNames[audienceOf(row) as keyof typeof audienceNames] ?? 'Not chosen yet';

export const rowProblems: Record<RowProblem, string> = {
  time: 'A time is missing or cannot be read',
  clock_change: 'The clocks changed at this time, so it is not certain',
  nobody: 'No name, email or registrant number',
  order: 'The leave time is before the join time',
  too_long_here: 'More than a day between joining and leaving',
  too_long: 'A name, email or number is too long',
  extra_cells: 'More cells than headings',
};

export const zoomErrors: Record<string, string> = {
  refused: 'Zoom refused it. Look at the session in Zoom, then try again.',
  unavailable: 'Zoom gave no clear answer after three tries.',
  daily_limit: 'Zoom takes three requests a day for one person and session. Try again tomorrow.',
};
export const zoomTaskOf = (task: ZoomTask) =>
  task.person === null
    ? 'The session itself'
    : `${task.placeStatus === 'cancelled' ? 'Take out' : 'Register'} ${task.person}`;
export const practiceNames: Record<PracticeAnswer, string> = {
  works: 'Works',
  unavailable: 'Does not answer',
  refused: 'Refuses everything',
  lost: 'Does the work, but the answer is lost',
};

export const matchProblems: Record<MatchProblem, string> = {
  no_email: 'No email address',
  other_email: 'Nobody registered with this address',
  disagree: 'The registration number and the address point at different people',
  cancelled_place: 'This person gave up their place',
  repeat: 'The same as an earlier row',
};
export const setAsideNames = {
  not_registered: 'Came without registering',
  not_a_person: 'Not a person, such as a recorder',
  repeat: 'The same row twice',
} as const;
export const resultNames: Record<Result, string> = {
  no_rule: 'No rule yet',
  no_report: 'No report yet',
  unknown: 'Not known yet',
  eligible: 'Qualifies',
  too_short: 'Too short',
  exception: 'Exception asked',
  absent: 'No attendance found',
};
export const resultTones: Record<Result, Tone> = {
  no_rule: 'neutral',
  no_report: 'neutral',
  unknown: 'warning',
  eligible: 'success',
  too_short: 'neutral',
  exception: 'info',
  absent: 'neutral',
};
export const certificateErrors: Record<string, string> = {
  letters: 'The name has a letter that cannot be printed. Correct the name.',
  not_made: 'It could not be made after three tries. Try again, or ask IT.',
};
export const changeNames = { correct: 'Correction', withdraw: 'Withdrawal' } as const;
export const ownCertificateNames: Record<OwnCertificate['state'], string> = {
  valid: 'Valid',
  waiting: 'Being made',
  replaced: 'Replaced',
  withdrawn: 'Withdrawn',
};
export const ownCertificateTones: Record<OwnCertificate['state'], Tone> = {
  valid: 'success',
  waiting: 'info',
  replaced: 'neutral',
  withdrawn: 'danger',
};
export const requestNames: Record<RequestState, string> = {
  waiting: 'Waiting for approval',
  approved: 'Approved',
  returned: 'Returned',
  withdrawn: 'Withdrawn',
};
export const requestTones: Record<RequestState, Tone> = {
  waiting: 'warning',
  approved: 'success',
  returned: 'danger',
  withdrawn: 'neutral',
};
/** Whole minutes and seconds, so that nobody has to guess about the last minute. */
export const lengthOf = (seconds: number) => `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
export const countsWords = (rule: { scheduledOnly: boolean }) =>
  rule.scheduledOnly
    ? 'Only time between the planned start and end counts'
    : 'All time in the session counts';

export const reportStateTones: Record<ReportState, Tone> = {
  cancelled: 'neutral',
  upcoming: 'info',
  no_report: 'warning',
  rows_open: 'warning',
  settled: 'success',
};
/** What is missing, what to do about it and where. */
export const taskWords: Record<
  TaskKind,
  { title: string; next: string; link: string; href: (event: string, item?: string) => string }
> = {
  no_report: {
    title: 'No attendance report',
    next: 'Download the report from Zoom and add it.',
    link: 'Add the report',
    href: (event) => `/staff/education/attendance?event=${event}`,
  },
  rows_open: {
    title: 'Rows need an answer',
    next: 'Say who each row belongs to. Until then nobody is called absent.',
    link: 'Answer the rows',
    href: (event) => `/staff/education/results?event=${event}`,
  },
  no_rule: {
    title: 'No approved attendance rule',
    next: 'Give the event a rule, so that people can qualify.',
    link: 'Give it a rule',
    href: (event) => `/staff/education/results?event=${event}`,
  },
  not_sent: {
    title: 'List not sent for approval',
    next: 'Read who qualifies, then send the list.',
    link: 'Send the list',
    href: (event) => `/staff/education/results?event=${event}`,
  },
  returned: {
    title: 'List returned',
    next: 'Read why it came back, correct it and send it again.',
    link: 'Correct the list',
    href: (event) => `/staff/education/results?event=${event}`,
  },
  list_waiting: {
    title: 'List waiting for approval',
    next: 'The approver decides. Remind them if it takes long.',
    link: 'See the list',
    href: (event) => `/staff/education/results?event=${event}`,
  },
  certificate_failed: {
    title: 'Certificate not made',
    next: 'Read why it failed, then try again or ask for a correction.',
    link: 'See the certificates',
    href: (event) => `/staff/education/certificates?event=${event}`,
  },
  change_waiting: {
    title: 'Correction or withdrawal waiting for approval',
    next: 'The approver decides. Remind them if it takes long.',
    link: 'See the request',
    href: (_event, item) => `/staff/education/certificates?certificate=${item}`,
  },
  zoom_failed: {
    title: 'Zoom task failed',
    next: 'Read why it failed, then try again.',
    link: 'See the failed tasks',
    href: () => '/staff/education/zoom',
  },
};
export const ownPastEventNames: Record<OwnPastEvent['state'], string> = {
  attended: 'You attended',
  absent: 'No attendance found',
  not_known: 'Attendance not known yet',
  cancelled: 'Event cancelled',
  given_up: 'You gave up your place',
};
export const ownPastEventTones: Record<OwnPastEvent['state'], Tone> = {
  attended: 'success',
  absent: 'neutral',
  not_known: 'info',
  cancelled: 'neutral',
  given_up: 'neutral',
};
