import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Env } from '../config/env';
import { logger } from '../logging/logger';

export interface EmailMessage {
  /**
   * The same for every attempt at one message. The provider must accept a key once only, which is what
   * prevents a second copy when the worker stops just after sending (D18).
   */
  key: string;
  /** Optional messages must use a separate stream, so that a complaint about news cannot stop a reset link. */
  stream: 'transactional' | 'optional';
  to: string;
  subject: string;
  text: string;
  html: string;
}
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Writes messages to disk, so local development never sends real email. Open the .html file to read one. */
class CaptureSender implements EmailSender {
  constructor(private readonly directory: string) {}
  async send(message: EmailMessage) {
    await mkdir(this.directory, { recursive: true });
    const file = path.join(this.directory, message.key.replace(/[^\w.-]/g, '-'));
    const note = `<header style="padding:12px 16px;border-bottom:2px solid #000;background:#fff;color:#000;font:16px sans-serif">Saved on this computer, not sent.<br>To: ${escape(message.to)}<br>Subject: ${escape(message.subject)}</header>`;
    const page = message.html.replace(/<body[^>]*>/, (body) => body + note);
    for (const [name, content] of [
      [`${file}.html`, page],
      [`${file}.json`, JSON.stringify(message, null, 2)],
    ] as const)
      // An existing file means that this key was accepted before, as a provider would answer.
      await writeFile(name, content, { flag: 'wx' }).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'EEXIST') throw error;
      });
  }
}

const service = 'https://api.resend.com/emails';
/** Shorter than the time after which another worker takes a message over. */
const patienceMs = 20_000;

/**
 * Sends through Resend (decision 44). It keeps each key for 24 hours, and our own attempts end after about six. A new
 * attempt can hold a new link, so its words differ. The service then says that the key was used with other words: the
 * first one was accepted, and a second copy must not go.
 */
class ResendSender implements EmailSender {
  constructor(
    private readonly key: string,
    private readonly from: string,
  ) {}
  async send(message: EmailMessage) {
    // Complaints about news must not stop a reset link, and a separate address for news does not exist.
    if (message.stream === 'optional') throw new Error('Optional messages have no service');
    const answer = await fetch(service, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(patienceMs),
      headers: {
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': message.key,
        'User-Agent': 'membership-portal',
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });
    if (answer.ok) return;
    const { name } = (await answer.json().catch(() => ({}))) as { name?: unknown };
    if (answer.status === 409 && name === 'invalid_idempotent_request') return;
    // Its explanation can repeat an address, so only the number and the short name are kept.
    const reason = typeof name === 'string' && /^[a-z_]{1,40}$/.test(name) ? name : 'unknown';
    logger.warn({ status: answer.status, reason }, 'the email service did not accept a message');
    throw new Error('The email service did not accept the message');
  }
}

/** Fails rather than dropping mail. */
class DisabledSender implements EmailSender {
  async send(): Promise<void> {
    throw new Error('Email delivery is not configured');
  }
}

export const emailReady = (env: Pick<Env, 'EMAIL_MODE'>) => env.EMAIL_MODE !== 'disabled';

/** On staging only the testers may get an email, whatever a record says. */
export const mayGetEmail = (env: Pick<Env, 'APP_ENV' | 'TESTER_EMAILS'>, address: string) =>
  env.APP_ENV !== 'staging' || env.TESTER_EMAILS.includes(address.trim().toLowerCase());

/** The last door. Everything that sends goes through it, also what does not ask first. */
class TestersOnly implements EmailSender {
  constructor(
    private readonly sender: EmailSender,
    private readonly env: Pick<Env, 'APP_ENV' | 'TESTER_EMAILS'>,
  ) {}
  async send(message: EmailMessage) {
    if (!mayGetEmail(this.env, message.to)) throw new Error('This address is not a tester');
    await this.sender.send(message);
  }
}

export function createEmailSender(
  env: Pick<Env, 'EMAIL_MODE'> &
    Partial<Pick<Env, 'APP_ENV' | 'RESEND_API_KEY' | 'EMAIL_FROM' | 'TESTER_EMAILS'>>,
  // Tests keep their messages apart from development.
  directory = path.join('.data', env.APP_ENV === 'test' ? 'test/email' : 'email'),
): EmailSender {
  if (env.EMAIL_MODE === 'capture') return new CaptureSender(directory);
  const { APP_ENV, RESEND_API_KEY, EMAIL_FROM, TESTER_EMAILS = [] } = env;
  if (env.EMAIL_MODE !== 'resend' || !APP_ENV || !RESEND_API_KEY || !EMAIL_FROM)
    return new DisabledSender();
  const name = APP_ENV === 'production' ? 'ICF Nigeria Portal' : 'ICF Nigeria Portal practice copy';
  return new TestersOnly(new ResendSender(RESEND_API_KEY, `${name} <${EMAIL_FROM}>`), {
    APP_ENV,
    TESTER_EMAILS,
  });
}
