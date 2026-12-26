import { run } from './change-secret';
import { loadEnvFile } from './load-env';

loadEnvFile('.env.local');
await run().catch((error: Error & { cause?: unknown }) => {
  // The words of a database error can hold values.
  console.error(error.cause ? 'The database refused it. Nothing was changed.' : error.message);
  process.exitCode = 1;
});
