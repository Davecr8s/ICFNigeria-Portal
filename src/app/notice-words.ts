import type { AudienceCount, NoticeAudience, NoticeProblem } from '@/modules/notifications';

export const noticeProblems: Record<NoticeProblem, string> = {
  not_allowed: 'Your role does not allow this.',
  closed: 'This is not open yet.',
  confirmation_needed: 'Confirm it is you, then try again.',
  invalid_input: 'Check the details. Every field has a shortest and a longest length.',
  wrong_day:
    'Check the days. A notice cannot go out in the past, and a reminder comes after it, within 60 days.',
  not_found: 'There is no such record.',
  not_open: 'This has already moved on. Reload the page.',
  changed: 'Somebody else changed this in the meantime. Reload the page to see their version.',
  own_work: 'You worked on this, so somebody else must decide.',
  other_office: 'Another office has to do this.',
  nobody: 'Nobody would get this notice now, so it cannot be sent for approval.',
  grown:
    'Many more people would get this than when it was sent for approval. Return it, so that it can be sent again.',
  same_words: 'A notice with the same words is already on its way or was sent in the last 30 days.',
  file_not_ready: 'The document has not passed its safety check yet. Wait a minute and try again.',
};

export const audienceNames: Record<NoticeAudience, string> = {
  active: 'Active members',
  lapsed: 'Lapsed members',
  pending: 'Pending members',
};
export const audienceWords = (audience: readonly NoticeAudience[]) => {
  const names = audience.map((one) => audienceNames[one]);
  return names.map((name, i) => (i ? name.toLowerCase() : name)).join(', ');
};
export const people = (count: number) => (count === 1 ? '1 person' : `${count} people`);
export const leftOutWords = ({ noAccount, unconfirmed }: AudienceCount) =>
  noAccount + unconfirmed === 0
    ? 'Nobody'
    : [
        noAccount ? `${people(noAccount)} without a portal account` : '',
        unconfirmed ? `${people(unconfirmed)} with an address that is not confirmed` : '',
      ]
        .filter(Boolean)
        .join(', ');
