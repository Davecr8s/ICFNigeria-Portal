import { readdirSync } from 'node:fs';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

const modules = readdirSync(new URL('./src/modules', import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

// Modules are used only through src/modules/<name>/index.ts.
const publicEntryOnly = {
  regex: '(^@/|/)modules/[^/]+/.+',
  message: 'Import a module through its public entry: @/modules/<name>.',
};
const noSiblingPaths = {
  regex: `^(\\.\\./)+(${modules.join('|')})(/|$)`,
  message: 'Import other modules as @/modules/<name>, not by relative path.',
};

const config = [
  {
    ignores: [
      '.data/**',
      '.next/**',
      'dist/**',
      'next-env.d.ts',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  ...nextVitals,
  ...nextTypescript,
  prettier,
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [publicEntryOnly] }],
      'no-console': 'error',
    },
  },
  {
    files: ['src/modules/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [publicEntryOnly, noSiblingPaths] }],
    },
  },
  {
    files: ['src/platform/**/*.{ts,tsx}', 'src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^@/|/)(modules|app)(/|$)',
              message: 'platform and ui must not depend on modules or app.',
            },
          ],
        },
      ],
    },
  },
];

export default config;
