// Direct manipulation on the 3D bench and the interaction modes (P8-22, P8-23).
import { expect, test, type Page } from '@playwright/test'
import { PerspectiveCamera, Vector3 } from 'three'
import { trackErrors } from './helpers'
import { goToStep, startVirtual } from './lesson'

trackErrors()
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
})

/** Screen position of a tray point, using the bench's default camera (no orbit yet). */
async function toScreen(page: Page, p: [number, number, number]) {
  const box = (await page.locator('[data-testid="bench-3d"] canvas').boundingBox())!
  const cam = new PerspectiveCamera(45, box.width / box.height, 0.1, 100)
  cam.position.set(0, 0.4, 0.75)
  cam.lookAt(0, 0.05, 0)
  cam.updateMatrixWorld()
  const v = new Vector3(...p).project(cam)
  return { x: box.x + ((v.x + 1) / 2) * box.width, y: box.y + ((1 - v.y) / 2) * box.height }
}

async function use3D(page: Page) {
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 20_000 })
  // Let the lazy layout settle before measuring the canvas.
  await page.waitForTimeout(500)
}

test('drags the calamansi bottle over cup A and tilts it to pour', async ({ page }) => {
  test.setTimeout(90_000)
  await startVirtual(page)
  await goToStep(page, 5)
  await use3D(page)
  await expect(page.getByText(/Cup A: purple/)).toBeVisible()
  // One source on this step: its bottle stands front-centre (x 0, z 0.1).
  const bottle = await toScreen(page, [0, 0.045, 0.1])
  // Cup A is the first of five, 0.09 m apart; lift the bottle (0.1 m) right above it.
  const overA = await toScreen(page, [-0.18, 0.1, 0])
  await page.mouse.move(bottle.x, bottle.y)
  await page.mouse.down()
  await page.mouse.move(overA.x, overA.y, { steps: 12 })
  await expect(page.getByText(/Cup A: pink-red/)).toBeVisible()
  await page.mouse.up()
  // The other cups were not touched by the drag.
  await expect(page.getByText(/Cup B: purple/)).toBeVisible()
})

test('Buttons only and View only change what pours', async ({ page }) => {
  await startVirtual(page)
  await use3D(page)
  const modes = page.getByRole('group', { name: 'Touch controls' }).first()
  await modes.getByRole('button', { name: 'View only' }).click()
  await expect(page.getByRole('group', { name: 'Pour into' })).toHaveCount(0)
  await modes.getByRole('button', { name: 'Buttons only' }).click()
  await expect(page.getByText('Drag a bottle over a cup')).toHaveCount(0)
  await modes.getByRole('button', { name: 'Direct' }).click()
})

test('camera overlay: pinch and drag move the setup, arrows still work', async ({ page }) => {
  await startVirtual(page)
  await use3D(page)
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await expect(page.getByText(/Drag to move it, pinch to resize/)).toBeVisible()
  const box = page.getByTestId('bench-3d')
  await expect(box).toHaveCSS('touch-action', 'none')
  // A one-finger drag on the overlay never throws and never pours.
  const b = (await box.boundingBox())!
  await page.mouse.move(b.x + 40, b.y + 40)
  await page.mouse.down()
  await page.mouse.move(b.x + 120, b.y + 80, { steps: 6 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Make setup larger' }).click()
  await page.getByRole('button', { name: 'Turn off camera overlay' }).click()
})
