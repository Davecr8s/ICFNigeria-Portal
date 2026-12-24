import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Env } from '../config/env';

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

/** Fails rather than dropping mail. */
class DisabledSender implements EmailSender {
  async send(): Promise<void> {
    throw new Error('Email delivery is not configured');
  }
}

export const emailReady = (env: Pick<Env, 'EMAIL_MODE'>) => env.EMAIL_MODE === 'capture';

export function createEmailSender(
  env: Pick<Env, 'EMAIL_MODE'> & Partial<Pick<Env, 'APP_ENV'>>,
  // Tests keep their messages apart from development.
  directory = path.join('.data', env.APP_ENV === 'test' ? 'test/email' : 'email'),
): EmailSender {
  return emailReady(env) ? new CaptureSender(directory) : new DisabledSender();
}
