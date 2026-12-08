// Touch & mouse on the 3D bench and the interaction modes (P8-22, P8-23).
import { expect, test, type Page } from '@playwright/test'
import { trackErrors } from './helpers'
import { FAKE_CAMERA } from './browserArgs'
import { goToStep, startVirtual } from './lesson'

trackErrors()
// Software WebGL on three parallel workers is slow: give every 3D test room.
test.describe.configure({ timeout: 90_000 })
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [...FAKE_CAMERA],
  },
})

/**
 * Screen position above a bench item (a vessel's mouth, a source's middle), `lift` mm
 * higher. The 3D bench registers this helper when a test drives it (navigator.webdriver).
 */
async function toScreen(page: Page, id: string, lift = 0) {
  await page.waitForFunction(() => !!(window as unknown as { __bench3d?: unknown }).__bench3d)
  const p = await page.evaluate(
    ([i, l]) =>
      (
        window as unknown as {
          __bench3d: { screen: (id: string, lift: number) => { x: number; y: number } | null }
        }
      ).__bench3d.screen(i as string, l as number),
    [id, lift] as const,
  )
  if (!p) throw new Error(`no bench item ${id}`)
  return p
}

async function use3D(page: Page) {
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 20_000 })
  // Let the lazy layout settle before measuring the canvas.
  await page.waitForTimeout(500)
}

test('drags the calamansi bottle over cup A and tilts it to pour', async ({ page }) => {
  // Five steps of a 3D lesson before the drag: about a minute alone on software WebGL,
  // longer while other 3D tests share the machine (CI's 2-core runner).
  test.setTimeout(240_000)
  await startVirtual(page)
  await goToStep(page, 5)
  await use3D(page)
  await expect(page.getByText(/Cup A: purple/)).toBeVisible()
  // The step's one source (calamansi) stands on the left; lift it over cup A's mouth.
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  const bottle = await toScreen(page, 'acid1')
  const overA = await toScreen(page, 'cupA', 30)
  await page.mouse.move(bottle.x, bottle.y)
  await page.mouse.down()
  // Few steps (B-147): the pour starts as the spout comes to rest over the mouth, and its
  // stream and reaction then keep software WebGL busy every frame on a 2-core runner, so
  // move steps still queued behind it starved and `mouse.move` timed out (the pour had
  // happened). Slow drags are tested in 2D and in the parity test.
  await page.mouse.move(overA.x, overA.y, { steps: 3 })
  await page.mouse.up()
  // The reaction is committed on release, so a cancelled gesture cannot pour.
  await expect(page.getByText(/Cup A: pink-red/)).toBeVisible({ timeout: 30_000 })
  // The other cups were not touched by the drag.
  await expect(page.getByText(/Cup B: purple/)).toBeVisible()
})

test('Buttons and View only change what pours', async ({ page }) => {
  await startVirtual(page)
  await use3D(page)
  // The interaction modes live in the Bench tools sheet (P8-164).
  const pick = async (name: string) => {
    await page.getByRole('button', { name: 'Bench tools' }).click()
    const sheet = page.getByRole('dialog', { name: 'Bench tools' })
    await sheet
      .getByRole('group', { name: 'How you work the bench' })
      .getByRole('button', { name })
      .click()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
  }
  await pick('View only')
  await expect(page.getByRole('group', { name: 'Pour into' })).toHaveCount(0)
  await pick('Buttons')
  await expect(page.getByText('Drag a bottle over a cup')).toHaveCount(0)
  await pick('Touch & mouse')
})

test('the wheel zooms and a right-drag turns the view, even in View only (P8-176)', async ({
  page,
}) => {
  await startVirtual(page)
  await use3D(page)
  await page.getByRole('button', { name: 'Bench tools' }).click()
  await page
    .getByRole('dialog', { name: 'Bench tools' })
    .getByRole('group', { name: 'How you work the bench' })
    .getByRole('button', { name: 'View only' })
    .click()
  await page.keyboard.press('Escape')
  const box = (await page.getByTestId('bench-3d').boundingBox())!
  const mid = { x: box.x + box.width / 2, y: box.y + box.height * 0.8 }
  const at = (p: { x: number; y: number }) => `${Math.round(p.x)},${Math.round(p.y)}`
  const start = at(await toScreen(page, 'cupA'))
  await page.mouse.move(mid.x, mid.y)
  await page.mouse.wheel(0, -400)
  await expect.poll(async () => at(await toScreen(page, 'cupA'))).not.toBe(start)
  const zoomed = at(await toScreen(page, 'cupA'))
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(mid.x + 120, mid.y, { steps: 6 })
  await page.mouse.up({ button: 'right' })
  await expect.poll(async () => at(await toScreen(page, 'cupA'))).not.toBe(zoomed)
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

test('cancel after aiming leaves Cup A unchanged', async ({ page }) => {
  test.setTimeout(240_000)
  await startVirtual(page)
  await goToStep(page, 5)
  await use3D(page)
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  const bottle = await toScreen(page, 'acid1')
  const overA = await toScreen(page, 'cupA', 30)
  await page.mouse.move(bottle.x, bottle.y)
  await page.mouse.down()
  await page.mouse.move(overA.x, overA.y, { steps: 3 })
  await page.waitForTimeout(500)
  await page
    .locator('[data-testid="bench-3d"] canvas')
    .dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', bubbles: true })
  await page.mouse.up()
  await expect(page.getByText(/Cup A: purple/)).toBeVisible()
  await expect(page.getByText(/Cup A: pink-red/)).toHaveCount(0)
})

test('reduced motion and missing GLBs keep the button pour usable', async ({ page }) => {
  test.setTimeout(240_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/bench/*.glb', (route) => route.abort())
  await page.addInitScript(() => {
    localStorage.setItem(
      'sinag-settings',
      JSON.stringify({
        state: {
          privacyAccepted: true,
          benchView: '3d',
          graphics: {
            preset: 'medium',
            sharpness: 1.5,
            antialias: true,
            realisticGlass: false,
            labels3d: true,
            animations: true,
          },
        },
        version: 2,
      }),
    )
  })
  await startVirtual(page)
  await goToStep(page, 5)
  await use3D(page)
  await page.getByRole('button', { name: 'Pour into Cup A' }).click()
  await expect(page.getByText(/Cup A: pink-red/)).toBeVisible()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible()
})
