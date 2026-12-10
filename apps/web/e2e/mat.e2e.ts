// Marker-anchored AR (P5-04): with the printed mat in front of the camera, the camera
// overlay finds it and puts the tray on it; "Place by hand" goes back to manual placing.
import { expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { showStageControls, trackErrors } from './helpers'
import { FAKE_CAMERA } from './browserArgs'
import { startVirtual } from './lesson'

const video = fileURLToPath(new URL('./fixtures/mat.y4m', import.meta.url))

trackErrors()
// Software WebGL on parallel workers is slow: give every 3D test room.
test.describe.configure({ timeout: 90_000 })
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [...FAKE_CAMERA, `--use-file-for-fake-video-capture=${video}`],
  },
})

test('the camera overlay anchors the tray to the printed mat', async ({ page }) => {
  test.setTimeout(90_000)
  await startVirtual(page)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await expect(page.getByText(/On the printed mat/)).toBeVisible({ timeout: 20_000 })
  // Said in the picture, white on a dark scrim, so it reads over any camera image (P8-165).
  const pill = page.getByTestId('mat-status')
  await expect(pill).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(pill).toHaveCSS('background-color', /rgba\(0, 0, 0, 0\.7\)|oklab\(0 0 0 \/ 0\.7\)/)
  // The five-cup bench is drawn smaller to fit the A4 mat (Job A)…
  await expect(page.getByText(/Shown at \d+% size to fit the mat/)).toBeVisible()
  // …and every item stands inside the mat's outline in the camera image.
  await page.waitForTimeout(1500) // let the pose filter settle
  const check = await page.evaluate(() => {
    const video = document.querySelector('[data-testid="bench-3d"] video') as HTMLVideoElement
    const hook = (window as unknown as { __bench3d?: { footprints(): { x: number; y: number }[] } })
      .__bench3d
    if (!video || !hook) return null
    const r = video.getBoundingClientRect()
    const vw = video.videoWidth
    const vh = video.videoHeight
    // object-fit: cover
    const k = Math.max(r.width / vw, r.height / vh)
    const ox = r.left + (r.width - vw * k) / 2
    const oy = r.top + (r.height - vh * k) / 2
    // The mat's page corners in the fixture video (make-mat-video.mjs).
    const quad = [
      [120, 110],
      [520, 110],
      [600, 420],
      [40, 420],
    ].map(([x, y]) => ({ x: ox + x * k, y: oy + y * k }))
    return { quad, points: hook.footprints(), slack: 0.03 * r.width }
  })
  expect(check).not.toBeNull()
  expect(check!.points.length).toBeGreaterThan(0)
  const { quad, points, slack } = check!
  // Inside a convex quad (clockwise on screen): on the inner side of every edge, give or
  // take `slack` px for the pose estimate.
  for (const p of points)
    for (let i = 0; i < 4; i++) {
      const a = quad[i]
      const b = quad[(i + 1) % 4]
      const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
      const dist = cross / Math.hypot(b.x - a.x, b.y - a.y)
      expect(dist, `point ${Math.round(p.x)},${Math.round(p.y)} edge ${i}`).toBeGreaterThan(-slack)
    }
  // Anchored: the manual placing arrows are gone.
  await expect(page.getByRole('button', { name: 'Make setup larger' })).toHaveCount(0)
  await showStageControls(page)
  await page.getByRole('button', { name: 'Place by hand' }).click()
  await expect(page.getByText(/Placed by hand/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Make setup larger' })).toBeVisible()
})
