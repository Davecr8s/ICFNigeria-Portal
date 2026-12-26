import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '../config/env';
import { logger } from '../logging/logger';
import { briefError } from '../logging/safe-console';
import * as schema from './schema';

function connect() {
  const pool = new Pool({
    connectionString: getEnv().DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5_000,
  });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on('error', (error) => logger.error(briefError(error), 'idle database connection lost'));
  return drizzle(pool, { schema });
}

export type Database = ReturnType<typeof connect>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type Executor = Database | Transaction;

// Kept on globalThis so development hot reloads do not leak connection pools.
const store = globalThis as typeof globalThis & { __icfDatabase?: Database };

export function getDatabase(): Database {
  store.__icfDatabase ??= connect();
  return store.__icfDatabase;
}
