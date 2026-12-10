// End-to-end tests (P8-06) against the production build at phone, tablet and desktop sizes.
//   npm run build && npm run test:e2e          (CI installs Chromium)
//   PW_CHANNEL=msedge npm run test:e2e         (local: use an installed Edge/Chrome)
import { defineConfig, devices } from '@playwright/test'

const channel = process.env.PW_CHANNEL || undefined

// The seven flags on by default since P8-331, turned off: the 4174 build keeps testing the
// pages people get with them off (today's first-run card, Settings, Teacher page, Lab Book).
const FLAGS_OFF = {
  VITE_FEATURE_PAPER_MODE: 'false',
  VITE_FEATURE_SECOND_OPINION: 'false',
  VITE_FEATURE_HAND_TRACKING: 'false',
  VITE_FEATURE_FULLSCREEN_CAMERA: 'false',
  VITE_FEATURE_LAB_JOURNAL: 'false',
  VITE_FEATURE_WELCOME: 'false',
  VITE_FEATURE_TEACHER_AREA: 'false',
}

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
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], channel } },
    { name: 'tablet', use: { ...devices['Galaxy Tab S4'], channel } },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, channel },
    },
  ],
  webServer: [
    {
      command: 'npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
    },
    {
      // A second build that knows a (fake) Supabase project, for the solo-mode AI test:
      // the test answers every Supabase request itself (page.route), so nothing leaves the
      // machine. The production build in dist/ stays without a project.
      command:
        'npx vite build --mode e2e --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port 4174 --strictPort --bypass-lock',
      url: 'http://localhost:4174',
      env: {
        ...FLAGS_OFF,
        VITE_SUPABASE_URL: 'https://e2e-mock.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'e2e-mock-public-key',
      },
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
    {
      // The fake Supabase project again, with the account redesigns that wait for after the
      // demo turned on (the welcome page P8-312, the Teacher area P8-318). Its own build, so
      // the 4174 tests keep today's Settings and Teacher pages.
      command:
        'npx vite build --mode e2e --outDir dist-accounts --emptyOutDir && npx vite preview --outDir dist-accounts --port 4176 --strictPort --bypass-lock',
      url: 'http://localhost:4176',
      env: {
        VITE_SUPABASE_URL: 'https://e2e-mock.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'e2e-mock-public-key',
        VITE_FEATURE_WELCOME: 'true',
        VITE_FEATURE_TEACHER_AREA: 'true',
      },
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
    {
      // A build with Paper Mode and Hand mode on (and Sandbox mode, on by default since P8-114), for the
      // sandbox's Paper Mode entry. Paper Mode stays off by default in production. `vite build` skips `prebuild`, so
      // copy the detector runtime and lessons first, as `npm run build` does (a fresh CI
      // checkout has no public/ort, and the Real-lab scan needs it).
      command:
        'node ../../scripts/sync-assets.mjs && npx vite build --mode e2e-sandbox --outDir dist-sandbox --emptyOutDir && npx vite preview --outDir dist-sandbox --port 4175 --strictPort --bypass-lock',
      url: 'http://localhost:4175',
      // Hand mode too (P8-181): off by default in production, tested here.
      env: {
        VITE_FEATURE_SANDBOX: 'true',
        VITE_FEATURE_PAPER_MODE: 'true',
        VITE_FEATURE_HAND_TRACKING: 'true',
        // The redesigns that wait for after the demo (P8-283 onward), tested here.
        VITE_FEATURE_FULLSCREEN_CAMERA: 'true',
        VITE_FEATURE_LAB_JOURNAL: 'true',
        // Recorded detections for scan-fixtures.e2e.ts (P8-211); unused unless a test sets them.
        VITE_E2E_DETECTIONS: 'true',
      },
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
  ],
})
