/** Runs once when the server starts, before any request is served. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('./platform/config/startup');
}
