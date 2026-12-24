import { defineConfig, devices } from '@playwright/test';
import { loadEnvFile } from './scripts/load-env';

loadEnvFile('.env.test.local');
process.env.SEED_PASSWORD ||= 'synthetic-password-e2e';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: process.env.APP_URL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 640 } },
      testMatch: 'pages.spec.ts',
    },
  ],
  // Runs the production build, so `npm run build` must come first.
  webServer: {
    command: 'npx next start --port 3210',
    url: `${process.env.APP_URL}/api/health`,
    reuseExistingServer: false,
    env: { ...(process.env as Record<string, string>) },
  },
});
