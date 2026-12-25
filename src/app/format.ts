const lagos = { timeZone: 'Africa/Lagos' } as const;

export const formatDate = (date: Date) =>
  new Intl.DateTimeFormat('en-GB', { ...lagos, dateStyle: 'medium' }).format(date);

export const formatTime = (date: Date) =>
  new Intl.DateTimeFormat('en-GB', { ...lagos, dateStyle: 'medium', timeStyle: 'short' }).format(
    date,
  );

/** One line for when something starts and ends, in the zone given. */
export function timeRange(startsAt: Date, endsAt: Date, timeZone: string): string {
  const day = (at: Date) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
      .format(at)
      .replace(',', '');
  const time = (at: Date) =>
    new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(at);
  return day(startsAt) === day(endsAt)
    ? `${day(startsAt)}, ${time(startsAt)} to ${time(endsAt)}`
    : `${day(startsAt)}, ${time(startsAt)} to ${day(endsAt)}, ${time(endsAt)}`;
}
export const monthOf = (at: Date) =>
  new Intl.DateTimeFormat('en-GB', { ...lagos, month: 'long', year: 'numeric' }).format(at);
