import { removeOldLimits } from '@/platform/auth/limits';
import { getEnv } from '@/platform/config/env';
import { checkStartup } from '@/platform/config/startup';
import { getDatabase } from '@/platform/database/client';
import { createEmailSender } from '@/platform/email/email';
import { createBoss } from '@/platform/jobs/client';
import { failedQueue } from '@/platform/jobs/queues';
import { logger } from '@/platform/logging/logger';
import { createEmailHandler } from './handlers';

await checkStartup();
const env = getEnv();
const boss = createBoss('worker');
await boss.start();

const sendEmail = createEmailHandler(createEmailSender(env));
await boss.work('email.send', async (jobs) => {
  const jobIds = jobs.map((job) => job.id);
  try {
    await sendEmail(jobs);
    logger.info({ jobIds }, 'email sent');
  } catch (error) {
    logger.warn({ jobIds, err: (error as Error).name }, 'email attempt failed');
    throw error;
  }
});
await boss.work(failedQueue('email.send'), async (jobs) => {
  logger.error({ jobIds: jobs.map((job) => job.id) }, 'email failed after all retries');
});
await removeOldLimits(getDatabase());
logger.info({ environment: env.APP_ENV }, 'worker started');

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await boss.stop({ graceful: true, timeout: 20_000 });
  await getDatabase().$client.end();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
