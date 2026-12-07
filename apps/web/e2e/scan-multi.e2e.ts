// Several items, counted once each (docs/plans/scan-accuracy.md, P8-98): a fake camera drifts
// and shakes over three held-out lab beakers. The Finder must count three, never more, frame
// after frame. (Items leaving the view and coming back are covered by tracker.test.ts.)
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { open, trackErrors } from './helpers'

trackErrors()

test('counts three beakers once each while the camera drifts and shakes over them', async ({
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
      // The three beaker photos (480 px squares in the composite) at 240 px, two on top
      // and one below, so all three fill the view at a size a 320 px detector reads, while
      // the camera drifts and shakes like a hand: a few pixels every 100 ms.
      const spots = [
        [40, 0],
        [360, 0],
        [200, 240],
      ]
      let t = 0
      const draw = () => {
        t++
        const dx = 12 * Math.sin(t / 8) + 3 * Math.sin(t * 1.7)
        const dy = 8 * Math.sin(t / 5)
        ctx.fillStyle = 'rgb(205,208,212)'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        spots.forEach(([x, y], i) =>
          ctx.drawImage(img, 40 + i * 520, 0, 480, 480, x + dx, y + dy, 240, 240),
        )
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
  // Many more frames from slightly different places: still three.
  await page.waitForTimeout(15_000)
  await expect(count).toHaveText('×3')
  // Stopping keeps the scan's count.
  await page.getByRole('button', { name: 'Stop scanning' }).click()
  await expect(count).toHaveText('×3')
})

// A fast pan (docs/plans/detection-accuracy.md, P8-137): the same three beakers in a row,
// wider than the view, swept side to side at 200 px/s, so one or two are in view at a time
// and each leaves and comes back. This is the pan that counted 4 to 6 beakers before
// (TESTING §2.2). The reach that grows with the time between frames and re-identifying a
// lost item keep each one item: three, never more. (At 400 px/s on a loaded machine the
// detector reads only one or two frames a second and can still count one too many.)
test('a fast pan over three identical beakers counts three', async ({ page }) => {
  test.setTimeout(150_000)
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
      // The row: three 240 px beakers 400 px apart on a 1100 px table.
      const row = [60, 460, 860]
      let t = 0
      const draw = () => {
        t++
        // Triangle wave over 460 px and back, 20 px every 100 ms.
        const p = (t * 20) % 920
        const cam = p < 460 ? p : 920 - p
        ctx.fillStyle = 'rgb(205,208,212)'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        row.forEach((x, i) => ctx.drawImage(img, 40 + i * 520, 0, 480, 480, x - cam, 120, 240, 240))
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
  // Several more sweeps: still three.
  await page.waitForTimeout(15_000)
  await expect(count).toHaveText('×3')
})
