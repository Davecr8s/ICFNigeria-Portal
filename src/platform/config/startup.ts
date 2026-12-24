import { logger } from '../logging/logger';
import { getEnv } from './env';

try {
  logger.info({ environment: getEnv().APP_ENV }, 'settings validated');
} catch (error) {
  // Written directly so the message is flushed before the process ends.
  process.stderr.write(`${(error as Error).message}\n`);
  process.exit(1);
}
