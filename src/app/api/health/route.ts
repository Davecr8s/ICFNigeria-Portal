import { sql } from 'drizzle-orm';
import { getDatabase } from '@/platform/database/client';
import { logger } from '@/platform/logging/logger';

export const dynamic = 'force-dynamic';

/** Public, so it reports status only and never the cause of a failure. */
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    await getDatabase().execute(sql`select 1`);
    return Response.json({ status: 'ok', database: 'ok' }, { headers });
  } catch (error) {
    logger.error({ err: (error as Error).name }, 'health check could not reach the database');
    return Response.json({ status: 'error', database: 'unreachable' }, { status: 503, headers });
  }
}
