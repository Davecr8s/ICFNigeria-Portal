// Bundles the worker and the migration command so a server needs no dev dependencies.
import { build } from 'esbuild';

await build({
  entryPoints: {
    worker: 'src/worker/index.ts',
    migrate: 'scripts/migrate.ts',
    'first-officers': 'scripts/first-officers.ts',
  },
  outdir: 'dist',
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  sourcemap: true,
});
