// Visual regression and frame-rate checks for the bench (P8-40, BENCH-ART §12).
//   npm run test:visual                      (PW_CHANNEL=msedge to use Edge)
//   npm run test:visual -- --update-snapshots (after an intended visual change)
// Runs against the dev server, because the bench gallery exists in development only.
// Not part of CI: WebGL pixels and frame rates differ between machines and GPUs, so
// the snapshots are kept for this machine family (Windows, SwiftShader) and the frame
// rate is a local check. CI keeps the logic tests.
import { defineConfig, devices } from '@playwright/test'

const channel = process.env.PW_CHANNEL || undefined

export default defineConfig({
  testDir: './e2e-visual',
  testMatch: /.*\.visual\.ts$/,
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  reporter: 'list',
  snapshotPathTemplate: '{testDir}/__snapshots__/{arg}{ext}',
  expect: {
    // Software WebGL takes a while to settle three canvases.
    timeout: 45_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL: 'http://localhost:5182',
    serviceWorkers: 'block',
    channel,
    launchOptions: {
      // Software WebGL: the same pixels on any machine of this family.
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, channel },
    },
  ],
  webServer: {
    command: 'npx vite --port 5182 --strictPort',
    url: 'http://localhost:5182',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
