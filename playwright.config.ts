import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Claude cloud containers ship their own Chromium, whose build differs from the one Playwright looks for.
const cloudChromium = '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: existsSync(cloudChromium) ? cloudChromium : undefined },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
