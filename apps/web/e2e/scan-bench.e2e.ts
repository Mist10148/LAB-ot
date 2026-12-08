// Scanned items onto the bench (P8-182–186): the Real-lab sandbox scans three held-out lab
// beakers (the ChemEq25 fixture scan-multi.e2e.ts uses, on a canvas camera), the group
// confirms, and three containers are on the bench, ready to report pours into.
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { open, trackErrors } from './helpers'

trackErrors()

test('three scanned beakers go on the bench after the group confirms', async ({ page }) => {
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
      const spots = [
        [40, 0],
        [360, 0],
        [200, 240],
      ]
      let t = 0
      const draw = () => {
        t++
        const dx = 6 * Math.sin(t / 8)
        ctx.fillStyle = 'rgb(205,208,212)'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        spots.forEach(([x, y], i) =>
          ctx.drawImage(img, 40 + i * 520, 0, 480, 480, x + dx, y, 240, 240),
        )
      }
      draw()
      const stream = canvas.captureStream(10)
      const timer = setInterval(draw, 100)
      stream.getVideoTracks()[0].addEventListener('ended', () => clearInterval(timer))
      return stream
    }
  }, image)
  await open(page, '/sandbox/real')
  await page.getByRole('button', { name: 'Scan table' }).click()
  const offer = page.getByRole('region', { name: 'Put these on the bench?' })
  const three = offer.getByRole('checkbox', { name: /^3 × (Beaker|Cup)$/ })
  await expect(three).toBeChecked({ timeout: 90_000 })
  await page.getByRole('button', { name: 'Stop scanning' }).click()
  const name = (await offer.getByRole('checkbox', { name: /3 × Beaker/ }).count())
    ? 'Beaker'
    : 'Cup'
  // Nothing goes on the bench before the tap.
  await offer.getByRole('button', { name: 'Put 3 on the bench' }).click()
  await expect(offer.getByRole('status')).toHaveText('3 containers are on the bench.')
  // The bench is the group's table now: report a pour into one of the scanned containers.
  await page.getByText("Add items the camera can't see").click()
  await page
    .getByRole('button', { name: /^.?\s*Vinegar$/ })
    .first()
    .click()
  const into = page.getByRole('combobox', { name: 'into', exact: true })
  // One empty starter cup made way; the three scanned ones are E, F and G.
  for (const letter of ['E', 'F', 'G'])
    await expect(into.locator('option', { hasText: `${name} ${letter}` })).toHaveCount(1)
  await expect(into.locator('option')).toHaveCount(6)
})
