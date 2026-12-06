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
  webServer: {
    // Physics on (P8-60): the slowed-CPU check sees what Auto picks with the feature live.
    command: 'npx vite --port 5182 --strictPort',
    env: { VITE_FEATURE_PHYSICS: 'true' },
    url: 'http://localhost:5182',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
