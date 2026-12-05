// End-to-end tests (P8-06) against the production build at phone, tablet and desktop sizes.
//   npm run build && npm run test:e2e          (CI installs Chromium)
//   PW_CHANNEL=msedge npm run test:e2e         (local: use an installed Edge/Chrome)
import { defineConfig, devices } from '@playwright/test'
import { SOFTWARE_GL } from './e2e/browserArgs'

const channel = process.env.PW_CHANNEL || undefined

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.e2e\.ts$/,
  fullyParallel: true,
  // Every bench test renders WebGL in software (SwiftShader) and some load the detector
  // models (multi-threaded WebAssembly): more than three at once starves the machine and
  // tests time out at random.
  workers: process.env.CI ? undefined : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
    channel,
    // Software WebGL on GPU-less CI runners (B-123).
    launchOptions: { args: SOFTWARE_GL },
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], channel } },
    { name: 'tablet', use: { ...devices['Galaxy Tab S4'], channel } },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, channel },
    },
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
})
