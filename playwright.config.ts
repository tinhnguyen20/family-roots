import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['line'], ['html', { open: 'never' }]] : 'html',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: [/mobile-.*\.spec\.ts/, /canvas-sync\.spec\.ts/, /tree-deleted-live\.spec\.ts/],
      use: { ...devices['Desktop Chrome'] },
    },
    // The specs that need the real API on :4000 and a database behind it. Kept
    // apart so `chromium` and `mobile` run with nothing but vite, and CI only
    // brings up Postgres and Redis for this project.
    {
      name: 'stack',
      testMatch: /(canvas-sync|tree-deleted-live)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    // Touch input is a different code path in d3-zoom than the mouse: the mobile
    // project is the only place a touch-only pan/pinch regression can show up.
    // Chromium rather than the iPhone's WebKit, because driving a finger needs
    // CDP's Input.dispatchTouchEvent; the phone-shaped part is the viewport,
    // `hasTouch` and `isMobile`, which is what the editor branches on.
    {
      name: 'mobile',
      testMatch: /mobile-.*\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 664 },
        deviceScaleFactor: 3,
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
})
