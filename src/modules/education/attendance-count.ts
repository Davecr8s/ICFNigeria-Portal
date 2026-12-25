/** The arithmetic of attendance and the matching of rows. No database here, so that every rule can be tested alone. */
export type Join = { joinedAt: Date; leftAt: Date };
export type Window = { startsAt: Date; endsAt: Date };

/**
 * Seconds in the session. Overlapping joins count once and the time between two joins does not count. With a window,
 * only time inside it does. Parts of a second are dropped at the very end, never rounded up.
 */
export function countSeconds(joins: readonly Join[], window: Window | null): number {
  const spans = joins
    .map(({ joinedAt, leftAt }): [number, number] => [
      Math.max(+joinedAt, window ? +window.startsAt : -Infinity),
      Math.min(+leftAt, window ? +window.endsAt : Infinity),
    ])
    .filter(([from, to]) => to > from)
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let reached = -Infinity;
  for (const [from, to] of spans) {
    total += Math.max(0, to - Math.max(from, reached));
    reached = Math.max(reached, to);
  }
  return Math.floor(total / 1000);
}

export type Result =
  /** The event has no approved rule, or no report yet. */
  | 'no_rule'
  | 'no_report'
  /** Rows without an owner could still belong to this person. */
  | 'unknown'
  | 'eligible'
  | 'too_short'
  | 'exception'
  | 'absent';

/** Having registered is never enough: without attendance the answer is "absent", also for an exception. */
export function judge(input: {
  seconds: number;
  joins: number;
  minimumMinutes: number | null;
  hasReport: boolean;
  openRows: number;
  hasException: boolean;
}): Result {
  if (!input.hasReport) return 'no_report';
  if (input.minimumMinutes === null) return 'no_rule';
  if (input.seconds >= input.minimumMinutes * 60) return 'eligible';
  if (input.openRows > 0) return 'unknown';
  if (input.seconds === 0) return 'absent';
  return input.hasException ? 'exception' : 'too_short';
}

export type Place = {
  id: string;
  name: string;
  email: string;
  status: 'registered' | 'cancelled';
  registrantId: string | null;
  /** Other addresses of the same member. Only ever a hint. */
  otherEmails: readonly string[];
};
export type Reported = { name: string | null; email: string | null; registrantId: string | null };
export type MatchProblem =
  | 'no_email'
  | 'other_email'
  /** The number of Zoom and the address point at different people. */
  | 'disagree'
  | 'cancelled_place'
  /** The very same row came earlier in the report. */
  | 'repeat';
export type Match =
  { placeId: string; basis: 'registrant' | 'email' } | { placeId: null; problem: MatchProblem };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Only an exact number or address matches by itself. Everything else is for a person. */
export function matchRow(row: Reported, places: readonly Place[], isRepeat: boolean): Match {
  if (isRepeat) return { placeId: null, problem: 'repeat' };
  const { email, registrantId } = row;
  const byNumber = registrantId
    ? places.find((place) => place.registrantId === registrantId)
    : undefined;
  const withEmail = email ? places.filter((place) => same(place.email, email)) : [];
  const byEmail = withEmail.find((place) => place.status === 'registered');
  if (byNumber) {
    if (email && !same(byNumber.email, email)) return { placeId: null, problem: 'disagree' };
    if (byNumber.status === 'registered') return { placeId: byNumber.id, basis: 'registrant' };
    return { placeId: null, problem: 'cancelled_place' };
  }
  if (byEmail)
    // Zoom gave this place another number, so the row belongs to some other registration.
    return registrantId && byEmail.registrantId
      ? { placeId: null, problem: 'disagree' }
      : { placeId: byEmail.id, basis: 'email' };
  if (withEmail.length) return { placeId: null, problem: 'cancelled_place' };
  return { placeId: null, problem: email ? 'other_email' : 'no_email' };
}

const wordsOf = (name: string) =>
  new Set(
    name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 1),
  );

/** Places that a person may want to look at first. Never a match by itself. */
export function suggestPlaces(row: Reported, places: readonly Place[]): Place[] {
  const name = wordsOf(row.name ?? '');
  const score = (place: Place) => {
    if (row.email && [place.email, ...place.otherEmails].some((one) => same(one, row.email!)))
      return 100;
    const shared = [...wordsOf(place.name)].filter((word) => name.has(word)).length;
    return shared >= Math.min(2, name.size) ? shared : 0;
  };
  return places
    .filter((place) => place.status === 'registered')
    .map((place) => ({ place, score: score(place) }))
    .filter((one) => one.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((one) => one.place);
}

/** Tells the same person again, and the very same row again. */
export const personKey = (row: Reported) =>
  JSON.stringify([row.name, row.email, row.registrantId].map((one) => one?.trim().toLowerCase()));
export const rowKey = (row: Reported & Join) => `${personKey(row)}:${+row.joinedAt}:${+row.leftAt}`;
