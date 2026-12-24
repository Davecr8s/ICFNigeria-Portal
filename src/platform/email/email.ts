import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Env } from '../config/env';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

/** Writes messages to disk so local development never sends real email. */
class CaptureSender implements EmailSender {
  constructor(private readonly directory: string) {}
  async send(message: EmailMessage) {
    await mkdir(this.directory, { recursive: true });
    const file = path.join(this.directory, `${Date.now()}-${randomUUID()}.json`);
    await writeFile(file, JSON.stringify(message, null, 2));
  }
}

/** Fails rather than dropping mail, so queued messages are retried and then flagged. */
class DisabledSender implements EmailSender {
  async send(): Promise<void> {
    throw new Error('Email delivery is not configured');
  }
}

export function createEmailSender(
  env: Pick<Env, 'EMAIL_MODE'>,
  directory = path.join('.data', 'email'),
): EmailSender {
  return env.EMAIL_MODE === 'capture' ? new CaptureSender(directory) : new DisabledSender();
}
