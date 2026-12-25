import { z } from 'zod';

const id = z.uuid();

/**
 * Every queue, with the shape of its payload, validated on send and on receipt. A payload holds only
 * an internal reference. Names, addresses, links and contents are read when the job runs.
 */
export const queues = {
  'message.send': z.object({ notificationId: id }),
  'file.check': z.object({ fileId: id }),
  'file.erase': z.object({ fileId: id }),
  'import.run': z.object({ importId: id }),
  'payment.notice': z.object({ noticeId: id }),
  /** Looks again whether settled dues activate or renew someone. Queued with the payment, so it runs after it. */
  'membership.update': z.object({ memberId: id }),
  /** Makes Zoom agree with the portal for one session or registration. */
  'zoom.sync': z.object({ syncId: id }),
  /** Reserved, so that it follows the same rules. Opened by the steps that build it (P21, P29). */
  'document.create': z.object({ documentId: id }),
  /** Emails queued before P09. The worker finishes them; nothing new is added. Remove after release 1A. */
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

const notOpen: ReadonlySet<QueueName> = new Set<QueueName>(['document.create', 'email.send']);
export const acceptsJobs = (name: QueueName) => !notOpen.has(name);

const day = 24 * 60 * 60;

/** Twelve retries, each wait up to twice the last and at most an hour: about six hours in all. */
export const queueOptions = {
  retryLimit: 12,
  retryDelay: 30,
  retryBackoff: true,
  retryDelayMax: 60 * 60,
  // A job whose worker stopped is tried again after this.
  expireInSeconds: 180,
  retentionSeconds: 14 * day,
  deleteAfterSeconds: day,
};

/** Failed jobs wait here for a person. The old email payloads hold addresses, so they go sooner. */
export const failedQueueOptions = (name: QueueName) => ({
  retentionSeconds: (name === 'email.send' ? 3 : 90) * day,
  deleteAfterSeconds: day,
});
