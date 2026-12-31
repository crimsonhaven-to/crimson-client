import { defineConfig, devices } from '@playwright/test';

const PORT = 5173;
const STUB_PORT = 5199;
const API = `http://127.0.0.1:${STUB_PORT}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  // Two workers leave enough CPU for the stub, Vite and video playback on CI.
  workers: 2,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    video: 'off',
  },
  projects: [
    { name: 'tv-540', use: { ...devices['Desktop Chrome'], viewport: { width: 960, height: 540 } } },
    { name: 'tv-1080', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } } },
  ],
  webServer: [
    {
      command: 'node e2e/support/stub-api.mjs',
      url: `${API}/__stub/ping`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`,
      url: `http://127.0.0.1:${PORT}`,
      env: { VITE_API_BASE_URL: API },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
