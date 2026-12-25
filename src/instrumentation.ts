/** Runs once when the server starts, before any request is served. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { keepConsoleSafe } = await import('./platform/logging/safe-console');
    keepConsoleSafe();
    const { checkStartup } = await import('./platform/config/startup');
    await checkStartup();
  }
}
