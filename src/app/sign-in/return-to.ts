/** Pages behind the sign-in that a public page may lead to. Each one still checks for itself who may see it. */
const places = ['/member/directory'];

/** Where to go after signing in, if a public page asked for one of these. Any other address is ignored. */
export const returnTo = (value: unknown): string | undefined =>
  places.find((place) => place === value);

/** Leads to the page: at once for somebody who is signed in, otherwise after the sign-in. */
export const linkTo = (place: string) => `/go?next=${encodeURIComponent(place)}`;
