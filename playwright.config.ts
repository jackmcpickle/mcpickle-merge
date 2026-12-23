import { defineConfig, devices } from '@playwright/test'

// CI machines have no graphics card. A Mac does, and drawing on it is many times faster.
const graphics =
  process.platform === 'darwin' && !process.env.CI
    ? ['--use-angle=metal', '--enable-gpu']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']

export default defineConfig({
  fullyParallel: true,
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:4178',
    trace: 'on-first-retry',
    launchOptions: { args: graphics },
  },
  webServer: { command: 'pnpm exec vite preview --host 127.0.0.1 --port 4178 --strictPort', port: 4178 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
})
