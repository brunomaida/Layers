import { defineConfig } from '@playwright/test';

// VE e2e only (ve/e2e), on its own static server: the app's playwright.config.js (testDir e2e/) never collects these.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5181',
    viewport: { width: 1440, height: 900 },
    launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {},
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: { command: 'node tools/serve.mjs 5181', url: 'http://127.0.0.1:5181/fixtures/host.html', reuseExistingServer: true, timeout: 30_000 },
});
