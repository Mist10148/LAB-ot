// Visual regression and frame-rate checks for the bench (P8-40, BENCH-ART §12).
//   npm run test:visual                      (PW_CHANNEL=msedge to use Edge)
//   npm run test:visual -- --update-snapshots (after an intended visual change)
// Runs against the dev server, because the bench gallery exists in development only.
// WebGL pixels differ between machines, so snapshots are kept per platform: `-win32` for
// local Windows runs, `-linux` from CI, which always renders inside one pinned Playwright
// Docker image (.github/workflows/visual.yml; refresh with "Update visual snapshots").
// The frame-rate check fails only when BENCH_FPS_GATE is on (default locally, off in CI,
// where runner speed varies); it always prints the figure (TESTING §1.4).
import { defineConfig, devices } from '@playwright/test'

const channel = process.env.PW_CHANNEL || undefined

// The seven flags on by default since P8-331, turned off: servers that keep testing (and
// picturing) the pages people get with them off.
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
  testDir: './e2e-visual',
  testMatch: /.*\.visual\.ts$/,
  fullyParallel: false,
  workers: 1,
  // CI runners (2 cores, software WebGL) take about 20 s per High screenshot: more room.
  timeout: process.env.CI ? 1_200_000 : 180_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // One set per platform: local Windows and the pinned Linux image never share pixels.
  snapshotPathTemplate: '{testDir}/__snapshots__/{arg}-{platform}{ext}',
  expect: {
    // Software WebGL takes a while to settle three canvases.
    timeout: process.env.CI ? 240_000 : 45_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL: 'http://localhost:5182',
    serviceWorkers: 'block',
    channel,
    launchOptions: {
      // Pinned software WebGL (SwiftShader through ANGLE), a fixed device scale and colour
      // profile: the same pixels on every run of one platform.
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--force-device-scale-factor=1',
        '--force-color-profile=srgb',
        '--font-render-hinting=none',
      ],
    },
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, channel },
    },
  ],
  webServer: [
    {
      // Physics on (P8-60): the slowed-CPU check sees what Auto picks with the feature live.
      command: 'npx vite --port 5182 --strictPort --bypass-lock',
      env: { ...FLAGS_OFF, VITE_FEATURE_PHYSICS: 'true' },
      url: 'http://localhost:5182',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      // Teacher page state A (P8-227): no class server, whatever .env.local says.
      command: 'npx vite --port 5183 --strictPort --bypass-lock',
      env: { ...FLAGS_OFF, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
      url: 'http://localhost:5183',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      // Teacher page state B: a fake project the test answers itself, so nothing leaves the machine.
      command: 'npx vite --port 5184 --strictPort --bypass-lock',
      env: {
        ...FLAGS_OFF,
        VITE_SUPABASE_URL: 'https://e2e-mock.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'e2e-mock-public-key',
      },
      url: 'http://localhost:5184',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      // The redesigns that wait for after the demo, flags on (P8-306 onward), with no class
      // server: the pictures of what each flag would show.
      command: 'npx vite --port 5185 --strictPort --bypass-lock',
      env: {
        ...FLAGS_OFF,
        VITE_SUPABASE_URL: '',
        VITE_SUPABASE_ANON_KEY: '',
        VITE_FEATURE_LAB_JOURNAL: 'true',
      },
      url: 'http://localhost:5185',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      // The Teacher area and welcome page (P8-325), flags on, against a fake project the test
      // answers itself (e2e/fakeAccounts.ts), so nothing leaves the machine.
      command: 'npx vite --port 5186 --strictPort --bypass-lock',
      env: {
        VITE_SUPABASE_URL: 'https://e2e-mock.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'e2e-mock-public-key',
        ...FLAGS_OFF,
        VITE_FEATURE_WELCOME: 'true',
        VITE_FEATURE_TEACHER_AREA: 'true',
      },
      url: 'http://localhost:5186',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
})
