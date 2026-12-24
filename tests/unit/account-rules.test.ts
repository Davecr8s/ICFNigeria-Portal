import { expect, it } from 'vitest';
import { safeReturn } from '@/app/account/safe-return';
import { isOpenAuthEndpoint } from '@/platform/auth/endpoints';
import { isTestIdentity } from '@/platform/auth/test-identity';

it('returns people only to our own signed-in pages', () => {
  expect(safeReturn('/staff/access')).toBe('/staff/access');
  const item = '/staff/membership/imports?item=IMP-ABCD-2345';
  expect(safeReturn(item)).toBe(item);
  expect(safeReturn(`${item}&next=//evil.example`)).toBe('/go');
  for (const value of [
    undefined,
    '',
    '//evil.example',
    '/\\evil.example',
    'https://evil.example',
    '/staff//evil.example',
    '/staff/../sign-in',
    '/staff?next=//evil.example',
    'javascript:alert(1)',
  ])
    expect(safeReturn(value), String(value)).toBe('/go');
});

it('opens only the sign-in endpoints the portal uses', () => {
  const open = (path: string) => isOpenAuthEndpoint(`http://localhost/api/auth${path}`);
  for (const path of ['/sign-in/email', '/reset-password/abc_1-2', '/get-session?x=1'])
    expect(open(path), path).toBe(true);
  for (const path of [
    '/sign-up/email',
    '/update-user',
    '/update-session',
    '/change-password',
    '/change-email',
    '/delete-user',
    '/list-sessions',
    '/revoke-sessions',
    '/two-factor/get-totp-uri',
    '/two-factor/disable',
    '/two-factor/generate-backup-codes',
    '/reset-password/a/b',
    '/',
  ])
    expect(open(path), path).toBe(false);
});

it('recognises addresses that can only be invented', () => {
  for (const email of ['a@example.test', 'A@Sub.Example.COM', 'a@x.test ', 'a@host.invalid'])
    expect(isTestIdentity(email), email).toBe(true);
  for (const email of ['a@icfnigeria.org', 'a@test.org', 'example@gmail.com', 'a@myexample.com'])
    expect(isTestIdentity(email), email).toBe(false);
});
