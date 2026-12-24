import { defineConfig } from 'drizzle-kit';

// Used only to generate SQL. Migrations are applied by scripts/migrate.ts.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/platform/database/schema/index.ts',
  out: './db/migrations',
});
