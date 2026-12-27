import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmailSender, mayGetEmail, type EmailMessage } from '@/platform/email/email';
import { logger } from '@/platform/logging/logger';
import { proxy } from '@/proxy';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const message: EmailMessage = {
  key: 'auth.password_reset-1',
  stream: 'transactional',
  to: 'one@tester.invalid',
  subject: 's',
  text: 't',
  html: '<p>t</p>',
};
const settings = {
  APP_ENV: 'staging',
  EMAIL_MODE: 'resend',
  RESEND_API_KEY: 're_invented_1',
  EMAIL_FROM: 'portal@mail.invalid',
  TESTER_EMAILS: ['one@tester.invalid'],
} as const;
const env = { ...settings, TESTER_EMAILS: [...settings.TESTER_EMAILS] };
/** The service answers this. */
function answers(status: number, body: object = {}) {
  const asked = vi.fn<(address: string, request: RequestInit) => Promise<Response>>(async () =>
    Response.json(body, { status }),
  );
  vi.stubGlobal('fetch', asked);
  return asked;
}

describe('the email service', () => {
  it('gets one message with its key, from the practice copy', async () => {
    const asked = answers(200, { id: 'x' });
    await createEmailSender(env).send(message);
    const [address, request] = asked.mock.calls[0]!;
    expect(address).toBe('https://api.resend.com/emails');
    expect(request.headers).toMatchObject({
      Authorization: 'Bearer re_invented_1',
      'Idempotency-Key': message.key,
    });
    expect(JSON.parse(request.body as string)).toEqual({
      from: 'ICF Nigeria Portal practice copy <portal@mail.invalid>',
      to: [message.to],
      subject: 's',
      text: 't',
      html: '<p>t</p>',
    });
  });

  it('counts as sent when an earlier attempt with other words was accepted', async () => {
    answers(409, { name: 'invalid_idempotent_request' });
    await expect(createEmailSender(env).send(message)).resolves.toBeUndefined();
  });

  it.each([
    [409, 'concurrent_idempotent_requests'],
    [401, 'validation_error'],
    [429, 'daily_quota_exceeded'],
    [500, 'application_error'],
    [302, undefined],
  ])('is asked again after %i %s, and its words are not kept', async (status, name) => {
    answers(status, { name, message: `refused ${message.to}` });
    const warned = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    await expect(createEmailSender(env).send(message)).rejects.toThrow(/did not accept/);
    expect(JSON.stringify(warned.mock.calls)).not.toContain(message.to);
  });

  it('never gets a message for somebody who is not a tester, or one that is optional', async () => {
    const asked = answers(200);
    const sender = createEmailSender(env);
    for (const wrong of [
      { ...message, to: 'member@elsewhere.invalid' },
      { ...message, stream: 'optional' as const },
    ])
      await expect(sender.send(wrong)).rejects.toThrow();
    // Without a list, or without the name of the environment, nobody is a tester.
    for (const more of [{ TESTER_EMAILS: undefined }, { APP_ENV: undefined }])
      await expect(createEmailSender({ ...env, ...more }).send(message)).rejects.toThrow();
    expect(asked).not.toHaveBeenCalled();
    expect(mayGetEmail(env, ' ONE@tester.invalid ')).toBe(true);
  });
});

describe('the password of the site', () => {
  const password = 'invented:words-1234';
  const ask = (path: string, given?: string) =>
    proxy(
      new NextRequest(`https://portal.invalid${path}`, {
        headers: given === undefined ? {} : { authorization: given },
      }),
    ).status;
  const basic = (text: string) => `Basic ${Buffer.from(text).toString('base64')}`;

  it('is asked for every page and address except the one that says the portal runs', () => {
    vi.stubEnv('SITE_PASSWORD', password);
    for (const path of [
      '/',
      '/sign-in',
      '/staff',
      '/api/join',
      '/api/auth/get-session',
      '/api/health/x',
      '/brand/icf.webp',
    ]) {
      expect(ask(path), path).toBe(401);
      expect(ask(path, basic(`anyone:${password}`)), path).toBe(200);
    }
    expect(ask('/api/health')).toBe(200);
  });

  it('refuses everything that is not exactly it', () => {
    vi.stubEnv('SITE_PASSWORD', password);
    for (const wrong of [
      '',
      'Basic',
      'Basic %%%',
      `Bearer ${password}`,
      basic(password),
      basic('a:'),
      basic(`a:${password} `),
      basic(`a:${password.slice(1)}`),
    ])
      expect(ask('/', wrong), wrong).toBe(401);
  });

  it('keeps staging shut when it is missing, and is not asked elsewhere', () => {
    vi.stubEnv('SITE_PASSWORD', '');
    vi.stubEnv('APP_ENV', 'staging');
    expect(ask('/', basic('a:'))).toBe(401);
    vi.stubEnv('APP_ENV', 'production');
    expect(ask('/')).toBe(200);
    expect(ask('/api/join')).toBe(200);
  });
});
