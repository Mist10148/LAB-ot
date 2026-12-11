// Touch & mouse on the 3D bench and the interaction modes (P8-22, P8-23).
import { expect, test, type Page } from '@playwright/test'
import { showStageControls, trackErrors } from './helpers'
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

test('an overfill keeps the camera stage stable and offers a fix in its controls', async ({
  page,
}) => {
  await startVirtual(page)
  await goToStep(page, 2)
  await use3D(page)
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  const stage = page.getByTestId('camera-stage')
  await expect(stage).toBeVisible()
  const before = (await stage.boundingBox())!
  const sheet = page.getByTestId('stage-sheet')
  // Step 2's safety reminder may have opened the sheet already.
  const show = sheet.getByRole('button', { name: 'Show controls' })
  if (await show.isVisible()) await show.click()
  const pour = sheet.getByRole('button', { name: 'Pour into Cup A' })
  await pour.click()
  await pour.click()
  await expect(sheet.getByTestId('bench-coach')).toContainText('too much')
  await expect(page.locator('[data-testid="toaster"] a[href^="/labbook"]').first()).toBeHidden()
  await expect(page.locator('.bench-shake:has(.camera-stage)')).toHaveCount(0)
  const after = (await stage.boundingBox())!
  expect(Math.abs(after.x - before.x)).toBeLessThan(1)
  expect(Math.abs(after.y - before.y)).toBeLessThan(1)
  expect(after.width).toBeCloseTo(before.width, 0)
  expect(after.height).toBeCloseTo(before.height, 0)
  await sheet.getByRole('button', { name: 'Hide controls' }).click()
  await expect(sheet.getByRole('button', { name: /Show controls.*Check an issue/ })).toBeVisible()
  await sheet.getByRole('button', { name: /Show controls.*Check an issue/ }).click()
  await sheet.getByTestId('coach-restart').click()
  await expect(sheet.getByTestId('bench-coach')).toBeEmpty()
})

test('simulated hand pointer can grab, move and cancel a 3D source', async ({ page }) => {
  await startVirtual(page)
  await goToStep(page, 2)
  await use3D(page)
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  const jar = await toScreen(page, 'extract')
  const cup = await toScreen(page, 'cupA')
  const send = async (type: string, p: { x: number; y: number }) => {
    await page.locator('[data-testid="bench-3d"] canvas').evaluate(
      (canvas, event) => {
        canvas.dispatchEvent(
          new PointerEvent(event.type, {
            bubbles: true,
            cancelable: true,
            pointerId: 1234,
            pointerType: 'mouse',
            isPrimary: true,
            clientX: event.p.x,
            clientY: event.p.y,
            button: event.type === 'pointermove' ? -1 : 0,
            buttons: event.type === 'pointercancel' || event.type === 'pointerup' ? 0 : 1,
          }),
        )
      },
      { type, p },
    )
  }
  await send('pointerdown', jar)
  await send('pointermove', cup)
  await expect(page.getByTestId('tilt-gauge')).toBeVisible()
  await send('pointercancel', cup)
  await expect(page.getByTestId('tilt-gauge')).toHaveCount(0)
  // A second grab must work after cancellation, with no stale R3F capture.
  await page.waitForTimeout(700)
  await send('pointerdown', await toScreen(page, 'extract'))
  await send('pointermove', cup)
  await expect(page.getByTestId('tilt-gauge')).toBeVisible()
  await send('pointerup', cup)
  await expect(page.getByTestId('tilt-gauge')).toHaveCount(0)
})

test('carries the calamansi bottle over cup A, tips it by hand and pours (P8-198)', async ({
  page,
}) => {
  // Five steps of a 3D lesson before the drag: about a minute alone on software WebGL,
  // longer while other 3D tests share the machine (CI's 2-core runner).
  test.setTimeout(240_000)
  await startVirtual(page)
  await goToStep(page, 5)
  await use3D(page)
  await expect(page.getByText(/Cup A: purple/)).toBeVisible()
  // The step's one source (calamansi) stands on the left; carry it over cup A's mouth.
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  const bottle = await toScreen(page, 'acid1')
  const overA = await toScreen(page, 'cupA')
  await page.mouse.move(bottle.x, bottle.y)
  await page.mouse.down()
  // Few steps (B-147): software WebGL on a 2-core runner starves long move queues.
  await page.mouse.move(overA.x, overA.y, { steps: 3 })
  // Carried over the mouth, upright: nothing pours.
  await expect(page.getByTestId('tilt-gauge')).toBeVisible()
  await page.waitForTimeout(600)
  await expect(page.getByText(/Cup A: purple/)).toBeVisible()
  // Hold still, then pull down: it tips past the pour angle and the stream flows. A slow
  // runner can still read the first step as a carry (it sees the rest late), so pull far
  // enough that the other two alone pass 70° (2 × 53 px × 0.9°/px).
  await page.mouse.move(overA.x, overA.y + 160, { steps: 3 })
  await expect(page.getByRole('meter', { name: 'Tilt' })).toHaveAttribute(
    'aria-valuenow',
    /^(7\d|8\d|9\d|1\d\d)$/,
  )
  // The engine is asked while it is still held, once the stream rests in the mouth.
  await expect(page.getByText(/Cup A: pink-red/)).toBeVisible({ timeout: 30_000 })
  await page.mouse.up()
  await expect(page.getByTestId('tilt-gauge')).toHaveCount(0)
  // The other cups were not touched by the drag.
  await expect(page.getByText(/Cup B: purple/)).toBeVisible()
})

/**
 * Liquid pixels in a band through a cup, sampled on every frame for `ms`. Needs the
 * WebGL buffer kept after each frame (`keepFrames`).
 */
function probeColumn(page: Page, at: { x: number; y: number }, ms: number) {
  return page.evaluate(
    ([x, y, ms]) =>
      new Promise<number[]>((done) => {
        const gl = document.querySelector('[data-testid="bench-3d"] canvas') as HTMLCanvasElement
        const r = gl.getBoundingClientRect()
        const k = gl.width / r.width
        // A band 50 px wide and 60 px tall from the rim down, around the cup's mouth.
        const [w, h] = [50, 60]
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const ctx = c.getContext('2d', { willReadFrequently: true })!
        const out: number[] = []
        const t0 = performance.now()
        const tick = () => {
          ctx.clearRect(0, 0, w, h)
          ctx.drawImage(gl, (x - 35 - r.left) * k, (y - r.top) * k, w * k, h * k, 0, 0, w, h)
          const d = ctx.getImageData(0, 0, w, h).data
          let n = 0
          // Purple and pink-red have more blue and more red than green. The blue ring under
          // the chosen cup (Direction E, #2f5bea) has less red than green, so it is not
          // counted: it moves from Cup A to Cup B with the pour (B-227).
          for (let i = 0; i < w * h; i++) {
            const [r, g, b] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]
            if (b - g > 15 && r - g > 15) n++
          }
          out.push(n)
          if (performance.now() - t0 < ms) requestAnimationFrame(tick)
          else done(out)
        }
        requestAnimationFrame(tick)
      }),
    [at.x, at.y, ms] as const,
  )
}

/** Keep the WebGL picture readable after each frame, for `probeColumn` (test only). */
async function keepFrames(page: Page) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      o?: object,
    ) {
      return get.call(
        this,
        type,
        type.startsWith('webgl') ? { ...o, preserveDrawingBuffer: true } : o,
      )
    } as typeof get
  })
}

test('pouring into Cup B leaves Cup A as it is (B-190)', async ({ page }) => {
  test.setTimeout(240_000)
  await keepFrames(page)
  await startVirtual(page)
  await goToStep(page, 2)
  await use3D(page)
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  const main = page.locator('main')
  await main.getByRole('button', { name: 'Pour into Cup A' }).click()
  await expect(page.getByText(/Cup A: purple/)).toBeVisible()
  await page.waitForTimeout(2500)
  const a = await toScreen(page, 'cupA')
  const probe = probeColumn(page, a, 1500)
  await main.getByRole('button', { name: 'Pour into Cup B' }).click()
  const frames = await probe
  const before = frames[0]
  expect(before).toBeGreaterThan(5)
  // Cup A's liquid never empties or refills while Cup B fills.
  // (The jar's scripted pour passes in front for a moment: allow some cover, not an empty cup.)
  expect(Math.min(...frames)).toBeGreaterThanOrEqual(before * 0.6)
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
  await showStageControls(page)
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
  await page.getByRole('button', { name: 'Exit camera' }).click()
})

test('a stream tipped over the bare tray leaves a puddle and pours nothing (P8-199)', async ({
  page,
}) => {
  test.setTimeout(240_000)
  await startVirtual(page)
  await goToStep(page, 5)
  await use3D(page)
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  const puddles = () =>
    page.evaluate(() =>
      (window as unknown as { __bench3d: { puddles: () => number } }).__bench3d.puddles(),
    )
  const bottle = await toScreen(page, 'acid1')
  // In front of the cups, between A and B: no mouth below.
  const a = await toScreen(page, 'cupA')
  const b = await toScreen(page, 'cupB')
  const bare = { x: (a.x + b.x) / 2, y: a.y + 70 }
  expect(await puddles()).toBe(0)
  await page.mouse.move(bottle.x, bottle.y)
  await page.mouse.down()
  await page.mouse.move(bare.x, bare.y, { steps: 3 })
  // No mouth here, so it tips only after a 300 ms rest, timed when the app handles the
  // move: leave a slow runner room, and pull far enough to tip even if one step carries.
  await page.waitForTimeout(1000)
  await page.mouse.move(bare.x, bare.y + 160, { steps: 3 })
  await page.waitForTimeout(1200)
  await page.mouse.up()
  await expect.poll(puddles).toBe(1)
  for (const cup of ['A', 'B', 'C', 'D', 'E'])
    await expect(page.getByText(new RegExp(`Cup ${cup}: purple`))).toBeVisible()
})

test('carrying over Cup A upright, then cancelling, pours nothing', async ({ page }) => {
  test.setTimeout(240_000)
  await startVirtual(page)
  await goToStep(page, 5)
  await use3D(page)
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  const bottle = await toScreen(page, 'acid1')
  const overA = await toScreen(page, 'cupA')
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

test('normal and fast carries knock no cup over in realistic physics (P8-197)', async ({
  page,
}) => {
  test.setTimeout(240_000)
  await page.addInitScript(() => {
    localStorage.setItem(
      'sinag-settings',
      JSON.stringify({
        state: {
          privacyAccepted: true,
          benchView: '3d',
          graphics: { preset: 'medium', physics: 'realistic', animations: true },
        },
        version: 2,
      }),
    )
  })
  await startVirtual(page)
  await goToStep(page, 5)
  await use3D(page)
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  const bottle = await toScreen(page, 'acid1')
  const cupA = await toScreen(page, 'cupA')
  const cupE = await toScreen(page, 'cupE')
  // A normal carry across every cup and back, then a fast flick across them; let go.
  await page.mouse.move(bottle.x, bottle.y)
  await page.mouse.down()
  await page.mouse.move(cupE.x, cupE.y, { steps: 12 })
  await page.mouse.move(cupA.x, cupA.y, { steps: 12 })
  await page.mouse.move(cupE.x, cupE.y, { steps: 2 })
  await page.mouse.up()
  await page.waitForTimeout(1500)
  await expect(page.getByRole('button', { name: /Stand.*up/i })).toHaveCount(0)
  for (const cup of ['A', 'B', 'C', 'D', 'E'])
    await expect(page.getByText(new RegExp(`Cup ${cup}: purple`))).toBeVisible()
})
