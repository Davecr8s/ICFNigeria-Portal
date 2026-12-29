export const newsPath = '/news-and-articles';
export const articlePath = ({ address }: { address: string }) => `${newsPath}/${address}`;

const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
/** 2026-12-24 as 24 December 2026. A draft may still have no day. */
export const dayOf = ({ date }: { date: string }) =>
  date ? day.format(new Date(date)) : 'No day yet';
