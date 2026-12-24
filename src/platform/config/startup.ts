import { assertNoTestIdentities } from '../auth/test-identity';
import { getDatabase } from '../database/client';
import { logger } from '../logging/logger';
import { getEnv } from './env';

/** Runs before the app or worker accepts work. Any problem stops the process. */
export async function checkStartup(): Promise<void> {
  try {
    const { APP_ENV } = getEnv();
    await assertNoTestIdentities(getDatabase(), APP_ENV);
    logger.info({ environment: APP_ENV }, 'settings validated');
  } catch (error) {
    // Written directly so the message is flushed before the process ends.
    const { message, cause } = error as Error;
    process.stderr.write(`${cause ? 'The database could not be checked' : message}\n`);
    process.exit(1);
  }
}
