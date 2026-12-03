// The Experiment Finder with a fake camera (P8-06): Chromium/Edge serve a synthetic video
// stream instead of a real camera, so the scan, the ONNX detector and Stop can be tested.
import { expect, test } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()

// Chromium/Edge serve a synthetic video stream instead of a real camera.
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
})

// Loading the 10 MB model and the WASM runtime is slow when three viewports run in parallel.
test.setTimeout(60_000)

test('scanning starts the camera and the detector, and Stop releases them', async ({ page }) => {
  await open(page, '/finder')
  await page.getByRole('button', { name: 'Scan table' }).click()
  // The camera stream is live…
  await expect
    .poll(() => page.evaluate(() => (document.querySelector('video')?.readyState ?? 0) >= 2), {
      timeout: 15_000,
    })
    .toBe(true)
  // …and the in-browser detector loads (ONNX Runtime Web) and reports its speed.
  await expect(page.getByText(/(WASM|WEBGPU) · \d+ ms/)).toBeVisible({ timeout: 45_000 })
  await page.getByRole('button', { name: 'Stop scanning' }).click()
  await expect(page.getByRole('button', { name: 'Scan table' })).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(() => !(document.querySelector('video') as HTMLVideoElement | null)?.srcObject),
    )
    .toBe(true)
})
