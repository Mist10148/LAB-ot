// Marker-anchored AR (P5-04): with the printed mat in front of the camera, the camera
// overlay finds it and puts the tray on it; "Place by hand" goes back to manual placing.
import { expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { trackErrors } from './helpers'
import { startVirtual } from './lesson'

const video = fileURLToPath(new URL('./fixtures/mat.y4m', import.meta.url))

trackErrors()
// Software WebGL on parallel workers is slow: give every 3D test room.
test.describe.configure({ timeout: 90_000 })
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${video}`,
    ],
  },
})

test('the camera overlay anchors the tray to the printed mat', async ({ page }) => {
  test.setTimeout(90_000)
  await startVirtual(page)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await expect(page.getByText(/On the printed mat/)).toBeVisible({ timeout: 20_000 })
  // Anchored: the manual placing arrows are gone.
  await expect(page.getByRole('button', { name: 'Make setup larger' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Place by hand' }).click()
  await expect(page.getByText(/Placed by hand/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Make setup larger' })).toBeVisible()
})
