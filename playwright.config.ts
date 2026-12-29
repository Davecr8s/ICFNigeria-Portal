import { defineConfig, devices } from '@playwright/test';
import { loadEnvFile } from './scripts/load-env';

loadEnvFile('.env.test.local');
process.env.SEED_PASSWORD ||= 'synthetic-password-e2e';

const publicLinks = (site: string) =>
  Object.fromEntries(
    ['WEBSITE', 'JOIN', 'RENEW', 'EVENTS', 'PRIVACY'].map((name) => [
      `${name}_URL`,
      site && `${site}/${name.toLowerCase()}`,
    ]),
  );

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  // For a whole test. Some open many pages, and a busy computer needs longer. Each check keeps its own, shorter limit.
  timeout: 60_000,
  use: { baseURL: process.env.APP_URL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 640 } },
      testMatch: 'pages.spec.ts',
    },
    {
      // The engine of Safari on phones and Macs.
      name: 'webkit',
      use: { ...devices['iPhone 13'] },
      testMatch: ['pages.spec.ts', 'accessibility.spec.ts'],
    },
  ],
  // Runs the production build, so `npm run build` must come first.
  webServer: [
    {
      command: 'npx next start --port 3210',
      url: `${process.env.APP_URL}/api/health`,
      reuseExistingServer: false,
      env: { ...(process.env as Record<string, string>), ...publicLinks('') },
    },
    {
      // The same build with every public link confirmed, and applications, events and payments closed. See entry.spec.ts
      // and payments.spec.ts.
      command: 'npx next start --port 3211',
      url: 'http://localhost:3211/api/health',
      reuseExistingServer: false,
      env: {
        ...(process.env as Record<string, string>),
        ...publicLinks('https://www.example.test'),
        APP_URL: 'http://localhost:3211',
        APPLICATIONS_MODE: 'closed',
        INVITATIONS_MODE: 'closed',
        EVENTS_MODE: 'closed',
        ATTENDANCE_MODE: 'closed',
        ELIGIBILITY_MODE: 'closed',
        CERTIFICATES_MODE: 'closed',
        MINUTES_MODE: 'closed',
        HANDOVER_MODE: 'closed',
        MEMBER_OVERSIGHT_MODE: 'closed',
        ENQUIRIES_MODE: 'closed',
        PAGE_VIEWS_MODE: 'closed',
        NOTICES_MODE: 'closed',
        RESOURCES_MODE: 'closed',
        ZOOM_MODE: 'disabled',
        PAYMENTS_MODE: 'disabled',
        SUPPORT_EMAIL: '',
        CONTACT_EMAIL: '',
      },
    },
  ],
});
