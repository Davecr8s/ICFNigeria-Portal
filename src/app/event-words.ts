import type { EventProblem, EventState, PublicEvent } from '@/modules/education';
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
  file_not_ready: 'The picture is still being checked, or was refused.',
  own_request: 'You helped to prepare this event, so someone else must decide.',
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
