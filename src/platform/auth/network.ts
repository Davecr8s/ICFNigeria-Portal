import { getIP } from 'better-auth/api';
import { getEnv } from '../config/env';

/**
 * The network address a request comes from, for limits. A visitor can write anything in this header, and the host adds
 * the real address after it. So it is read from the end, past our own servers. The sign-in library reads it in the
 * same way. Addresses that cannot be told apart share one limit.
 */
export const networkOf = (request: Request): string =>
  getIP(request.headers, {
    advanced: { ipAddress: { trustedProxies: getEnv().TRUSTED_PROXIES } },
  }) ?? 'unknown';
