import { defineConfig, devices } from '@playwright/test';

/**
 * E2E + accessibility. The site is tested from the production build (`astro preview`);
 * the admin from its dev server. Run `npm run build` first (CI does).
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: [['list']],
  // Uses installed Chrome locally; CI can `npx playwright install chromium` and set PW_BUNDLED=1.
  use: { trace: 'retain-on-failure', ...(process.env.PW_BUNDLED ? {} : { channel: 'chrome' }) },
  projects: [
    { name: 'site', testIgnore: /admin/, use: { ...devices['Desktop Chrome'], ...(process.env.PW_BUNDLED ? {} : { channel: 'chrome' }), baseURL: 'http://localhost:4323' } },
    { name: 'admin', testMatch: /admin/, use: { ...devices['Desktop Chrome'], ...(process.env.PW_BUNDLED ? {} : { channel: 'chrome' }), baseURL: 'http://127.0.0.1:4322' } },
  ],
  webServer: [
    // --ignore-lock keeps `astro preview` in the foreground (Astro backgrounds it when run by an AI agent).
    { command: 'npx astro preview --port 4323 --ignore-lock', url: 'http://localhost:4323/', reuseExistingServer: !process.env.CI },
    { command: 'npm run admin', url: 'http://127.0.0.1:4322/', reuseExistingServer: !process.env.CI, env: { ADMIN_NO_OPEN: '1' } },
  ],
});
