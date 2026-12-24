import type { EmailSender } from '@/platform/email/email';
import { queues } from '@/platform/jobs/queues';

/** Delivery is at least once: a crash after sending can repeat a message. */
export function createEmailHandler(sender: EmailSender) {
  return async (jobs: { id: string; data: unknown }[]) => {
    for (const job of jobs) await sender.send(queues['email.send'].parse(job.data));
  };
}
