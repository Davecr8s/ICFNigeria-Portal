import { openRoutes } from './routes';

/** Open to everybody, but not a page to read: a service, a step of an account, or something for the team. */
const notToRead =
  /^\/(api|account|admin|activate\/confirm|go|no-access|style-guide|search\/results)(\/|$)/;
const patterns = openRoutes
  .filter((path) => !notToRead.test(path))
  .map((path) => new RegExp(`^${path.replace(/\[[^\]]+\]/g, '[^/]+')}/?$`));

/** Whether a link in the text of the website may lead to this address of ours. */
export const isOwnPage = (path: string) => patterns.some((pattern) => pattern.test(path));
