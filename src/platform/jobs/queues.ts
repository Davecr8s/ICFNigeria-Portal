import { z } from 'zod';

/** Every queue, with the shape of its payload. Payloads are validated on send and on receipt. */
export const queues = {
  'email.send': z.object({
    to: z.email(),
    subject: z.string().min(1).max(200),
    text: z.string().min(1),
  }),
} as const;

export type QueueName = keyof typeof queues;
export type JobData<Q extends QueueName> = z.infer<(typeof queues)[Q]>;

export const queueNames = Object.keys(queues) as QueueName[];
export const failedQueue = (name: QueueName) => `${name}.failed`;

// Payloads can hold contact details and one-time links, so they are not kept long.
export const retention = {
  retentionSeconds: 3 * 24 * 60 * 60,
  deleteAfterSeconds: 24 * 60 * 60,
};

export const queueOptions = { ...retention, retryLimit: 5, retryDelay: 30, retryBackoff: true };
