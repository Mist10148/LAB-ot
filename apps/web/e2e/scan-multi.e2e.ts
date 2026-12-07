// Several items, counted once each (docs/plans/scan-accuracy.md, P8-98): a fake camera pans
// across three held-out lab beakers and back, again and again. The Finder must count three,
// never more as the same beakers come back into view.
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { open, trackErrors } from './helpers'

trackErrors()

test('counts three beakers once each while the camera pans across them and back', async ({
  page,
}) => {
  test.setTimeout(150_000)
  // Three ChemEq25 v3 test images (CC BY 4.0, credited in CREDITS.md) side by side, 1600×480.
  const path = fileURLToPath(new URL('./fixtures/chemeq25-three-beakers.jpg', import.meta.url))
  const image = `data:image/jpeg;base64,${readFileSync(path).toString('base64')}`
  await page.addInitScript((source) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const img = new Image()
      img.src = source
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 480
      const ctx = canvas.getContext('2d')!
      // A slow pan, 20 px every 100 ms, across the table and back.
      const span = img.width - canvas.width
      let x = 0
      let step = 20
      const draw = () => {
        ctx.drawImage(img, x, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height)
        if (x + step > span || x + step < 0) step = -step
        x += step
      }
      draw()
      const stream = canvas.captureStream(10)
      const timer = setInterval(draw, 100)
      stream.getVideoTracks()[0].addEventListener('ended', () => clearInterval(timer))
      return stream
    }
  }, image)
  await open(page, '/finder')
  await page.getByRole('button', { name: 'Scan table' }).click()
  const count = page.getByTestId('count-container_clear')
  await expect(count).toHaveText('×3', { timeout: 90_000 })
  // Two more passes across the same beakers: still three.
  await page.waitForTimeout(10_000)
  await expect(count).toHaveText('×3')
  // Stopping keeps the scan's count.
  await page.getByRole('button', { name: 'Stop scanning' }).click()
  await expect(count).toHaveText('×3')
})
