/** Plain words for the sign-in library's answers. Never says whether an address has an account. */
export function authMessage(error: { status: number; code?: string }, wrong: string): string {
  if (error.status === 429)
    return 'Too many attempts. Wait a minute and try again. After many wrong tries the wait is up to 15 minutes.';
  if (error.status >= 500) return 'This is unavailable right now. Try again shortly.';
  if (error.code === 'CODE_ALREADY_USED')
    return 'That code was already used. Wait for your app to show the next one.';
  if (
    error.code === 'INVALID_TWO_FACTOR_COOKIE' ||
    error.code === 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE'
  )
    return 'This sign-in has expired. Enter your email and password again.';
  return wrong;
}

export const unreachable = 'Could not reach the portal. Check your connection and try again.';
