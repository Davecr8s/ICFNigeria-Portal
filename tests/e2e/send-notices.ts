import { sendDueNotices } from '@/modules/notifications';
import { getDatabase } from '@/platform/database/client';
import { stopSender } from '@/platform/jobs/client';

// The worker looks every three minutes. This is the same step, so that a browser test does not wait for it.
const done = await sendDueNotices(getDatabase());
await stopSender();
await getDatabase().$client.end();
if (done.failed) throw new Error(`${done.failed} failed`);
