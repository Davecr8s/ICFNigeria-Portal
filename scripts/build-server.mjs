// Bundles the worker and the commands that a server runs, so a server needs no dev dependencies.
import { build } from 'esbuild';

await build({
  entryPoints: {
    worker: 'src/worker/index.ts',
    migrate: 'scripts/migrate.ts',
    'first-officers': 'scripts/first-officers.ts',
    backup: 'scripts/backup.ts',
    monitor: 'scripts/monitor.ts',
    'new-secret': 'scripts/new-secret.ts',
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
