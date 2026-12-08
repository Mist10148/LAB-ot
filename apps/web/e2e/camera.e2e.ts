// The Experiment Finder with a fake camera (P8-06): Chromium/Edge serve a synthetic video
// stream instead of a real camera, so the scan, the ONNX detector and Stop can be tested.
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { open, trackErrors } from './helpers'
import { FAKE_CAMERA } from './browserArgs'

trackErrors()

// Chromium/Edge serve a synthetic video stream instead of a real camera.
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [...FAKE_CAMERA],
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

test('recognizes a held-out lab beaker through the camera', async ({ page }) => {
  // ChemEq25 v3 test image (CC BY 4.0), credited in CREDITS.md.
  const path = fileURLToPath(new URL('./fixtures/chemeq25-beaker.jpg', import.meta.url))
  const image = `data:image/jpeg;base64,${readFileSync(path).toString('base64')}`
  await page.addInitScript((source) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const img = new Image()
      img.src = source
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const stream = canvas.captureStream(10)
      const timer = setInterval(() => ctx.drawImage(img, 0, 0), 100)
      stream.getVideoTracks()[0].addEventListener('ended', () => clearInterval(timer))
      return stream
    }
  }, image)
  await open(page, '/finder')
  await page.getByRole('button', { name: 'Scan table' }).click()
  // The label leads with the material's drawing (the emoji only when there is none).
  await expect(
    page.locator('span:has(> svg[data-material])').filter({ hasText: /^\s*beaker$/ }),
  ).toBeVisible({
    timeout: 45_000,
  })
  await expect(page.getByText(/Clear cup or glass.*seen/)).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Stop scanning' }).click()
})
