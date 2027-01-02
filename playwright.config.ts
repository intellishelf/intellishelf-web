import { defineConfig, devices } from '@playwright/test';
import process from 'node:process';

// Set BASE_URL to test an app that is already running. Otherwise Playwright starts its own
// web app and API on separate ports, so the specs never write to whatever the API on 8080 uses.
const startApp = !process.env.BASE_URL;
const WEB_URL = 'http://localhost:3100';
const API_URL = 'http://localhost:8180';

// The specs read API_BASE_URL.
if (startApp) process.env.API_BASE_URL = `${API_URL}/api`;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.BASE_URL ?? WEB_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: startApp
    ? [
        {
          name: 'API',
          command:
            'cd ../intellishelf-api && docker compose up -d --wait mongodb azurite && dotnet run --project src/Intellishelf.Api --launch-profile e2e',
          url: `${API_URL}/api/health`,
          // The first run may pull Docker images and restore packages.
          timeout: 300_000,
          stdout: 'pipe',
        },
        {
          name: 'Web',
          command: 'npm run dev -- --port 3100 --strictPort',
          url: WEB_URL,
          env: { VITE_API_BASE_URL: API_URL },
        },
      ]
    : undefined,
});
