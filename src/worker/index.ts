import {
  checkPayments,
  createPaymentGateway,
  paymentsOpen,
  processNotice,
  processWaitingNotices,
} from '@/modules/finance';
import {
  activateIfReady,
  activateWaiting,
  lapseOverdue,
  renewIfReady,
  renewWaiting,
} from '@/modules/identity';
import { createCertificateMaker, createZoom, createZoomSync, zoomReady } from '@/modules/education';
import { applyDueHandovers } from '@/modules/governance';
import { createImportRun } from '@/modules/membership';
import {
  eraseEmailedEnquiries,
  noticeStillNeeded,
  queueReminders,
  reminderStillNeeded,
  sendDueNotices,
} from '@/modules/notifications';
import { createPictureMeasure } from '@/modules/website';
import { getEnv } from '@/platform/config/env';
import { checkStartup } from '@/platform/config/startup';
import { getDatabase } from '@/platform/database/client';
import { createEmailSender, emailReady } from '@/platform/email/email';
import { createFileCheck } from '@/platform/files/check';
import { createFileErase } from '@/platform/files/retention';
import { createScanner } from '@/platform/files/scanner';
import { uploadsReady } from '@/platform/files/upload';
import { createBoss, stopSender } from '@/platform/jobs/client';
import { JobError, runQueue } from '@/platform/jobs/run';
import { logger } from '@/platform/logging/logger';
import { keepConsoleSafe } from '@/platform/logging/safe-console';
import { mailboxes } from '@/platform/database/schema';
import { createDelivery, mailboxAddress } from '@/platform/messages/deliver';
import { createStorage, storageReady } from '@/platform/storage/storage';
import { keepHouse } from './housekeeping';

keepConsoleSafe();
await checkStartup();
const env = getEnv();
const db = getDatabase();
const boss = createBoss('worker');
await boss.start();

const ready = {
  email: emailReady(env),
  files: uploadsReady(),
  mailboxes: mailboxes.filter((name) => mailboxAddress(name)),
  zoom: zoomReady(env),
};
const sender = createEmailSender(env);
/** Without its service a job fails, waits and shows on the Background jobs page. */
const notConfigured = async (): Promise<string> => {
  throw new JobError('not_configured');
};

await runQueue(
  boss,
  'message.send',
  createDelivery(db, ready.email ? sender : null, (target) =>
    target.type === 'member_notice'
      ? noticeStillNeeded(db, target)
      : reminderStillNeeded(db, target),
  ),
);
function checkFile() {
  const storage = createStorage(env);
  const check = createFileCheck(db, storage, createScanner(env));
  const measure = createPictureMeasure(db, storage);
  return async (job: { fileId: string }) => {
    const outcome = await check(job);
    // Also after a check that was over already, in case an earlier attempt stopped between the two.
    if (outcome === 'released' || outcome === 'already_checked') await measure(job.fileId);
    return outcome;
  };
}
await runQueue(boss, 'file.check', ready.files ? checkFile() : notConfigured);
await runQueue(
  boss,
  'file.erase',
  storageReady(env) ? createFileErase(db, createStorage(env)) : notConfigured,
);
await runQueue(
  boss,
  'import.run',
  storageReady(env) ? createImportRun(db, createStorage(env)) : notConfigured,
);
await runQueue(boss, 'payment.notice', async ({ noticeId }) => {
  if (!paymentsOpen()) return notConfigured();
  return processNotice(db, createPaymentGateway(env), noticeId);
});
await runQueue(boss, 'membership.update', async ({ memberId }) => {
  const { outcome } = await activateIfReady(db, memberId);
  // Someone who is not pending may have paid renewal dues.
  return outcome === 'not_pending' ? renewIfReady(db, memberId) : outcome;
});
await runQueue(
  boss,
  'document.create',
  storageReady(env) ? createCertificateMaker(db, createStorage(env)) : notConfigured,
);
await runQueue(boss, 'zoom.sync', ready.zoom ? createZoomSync(db, createZoom(env)) : notConfigured);
// Emails queued by the version before P09.
await runQueue(boss, 'email.send', async ({ to, subject, text }, jobId) => {
  if (!ready.email) throw new JobError('not_configured');
  const html = `<!doctype html><html lang="en"><title>Message</title><body><pre style="white-space:pre-wrap">${text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre></body></html>`;
  await sender.send({
    key: `email.send-${jobId}`,
    stream: 'transactional',
    to,
    subject,
    text,
    html,
  });
  return 'sent';
});

async function housekeeping() {
  // First and on its own, so that nothing else can delay the end of somebody's access.
  try {
    const handed = await applyDueHandovers(db);
    if (handed.done) logger.info(handed, 'handovers done');
    if (handed.held) logger.error(handed, 'handovers held back: nobody would be left to authorise');
  } catch (error) {
    logger.error({ err: (error as Error).name }, 'handovers not checked');
  }
  try {
    const counts = await keepHouse(db, ready);
    const activated = await activateWaiting(db);
    if (activated) logger.info({ activated }, 'memberships activated');
    // Settled dues first, so that nobody who paid lapses or is reminded.
    const renewed = await renewWaiting(db);
    const lapsed = await lapseOverdue(db);
    const reminders = await queueReminders(db);
    if (renewed || lapsed || reminders)
      logger.info({ renewed, lapsed, reminders }, 'renewals checked');
    const erased = await eraseEmailedEnquiries(db);
    if (erased) logger.info({ erased }, 'enquiries erased, because their list is closed');
    const notices = await sendDueNotices(db);
    if (notices.failed) logger.error(notices, 'a notice to members could not be sent');
    else if (notices.sent || notices.rehearsed || notices.stopped || notices.reminded)
      logger.info(notices, 'notices to members checked');
    if (counts.messagesFailed) logger.error(counts, 'messages failed after all retries');
    else logger.debug(counts, 'housekeeping done');
  } catch (error) {
    logger.error({ err: (error as Error).name }, 'housekeeping failed');
  }
}
await housekeeping();
const timer = setInterval(housekeeping, 3 * 60_000);
/** Someone may close the browser after paying, so the worker asks the provider too. */
let asking = false;
async function askAboutPayments() {
  if (asking || !paymentsOpen()) return;
  asking = true;
  try {
    const gateway = createPaymentGateway(env);
    await checkPayments(db, gateway);
    await processWaitingNotices(db, gateway);
  } catch (error) {
    logger.error({ err: (error as Error).name }, 'payments not checked');
  } finally {
    asking = false;
  }
}
await askAboutPayments();
const paymentTimer = setInterval(askAboutPayments, 60_000);
logger.info(
  {
    environment: env.APP_ENV,
    ready: Object.keys(ready).filter((name) => ready[name as keyof typeof ready]),
  },
  'worker started',
);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  clearInterval(paymentTimer);
  await boss.stop({ graceful: true, timeout: 20_000 });
  await stopSender();
  await db.$client.end();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
