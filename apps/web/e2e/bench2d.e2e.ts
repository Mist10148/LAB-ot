// The 2D bench and the fallback from 3D (P8-14 to P8-16).
import { expect, test, type Page } from '@playwright/test'
import { trackErrors } from './helpers'
import { completeStep, startVirtual, stepNumber } from './lesson'

trackErrors()

/** Make every WebGL context request fail, as on a phone without WebGL. */
async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      id: string,
      ...rest: unknown[]
    ) {
      if (/webgl/i.test(id)) return null
      return (original as (...a: unknown[]) => RenderingContext | null).call(this, id, ...rest)
    } as typeof original
  })
}

test('without WebGL the virtual lesson runs on the 2D bench to the end', async ({ page }) => {
  test.setTimeout(90_000)
  await disableWebGL(page)
  await startVirtual(page)
  await expect(page.getByTestId('bench-2d')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  // Nothing to switch to: 3D can't run here.
  await expect(page.getByRole('group', { name: 'Bench view' })).toHaveCount(0)

  for (let guard = 0; guard < 20 && !/\/summary\//.test(page.url()); guard++) {
    const n = await stepNumber(page)
    await completeStep(page, n)
    const check = page.getByRole('button', { name: 'Check my step' })
    if (await check.isVisible()) await check.click()
    const next = page.getByRole('button', { name: /^(Next|Finish)/ })
    await expect(next, `step ${n} should pass`).toBeEnabled({ timeout: 10_000 })
    await next.click()
    await expect
      .poll(async () => /\/summary\//.test(page.url()) || (await stepNumber(page)) !== n)
      .toBe(true)
  }
  await expect(page).toHaveURL(/\/summary\//)
  // No backend in this build: no "Save your progress?" offer (P8-111).
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.getByTestId('save-progress')).toHaveCount(0)
})

test('pours by carrying a bottle and tipping it by hand on the 2D bench', async ({ page }) => {
  await disableWebGL(page)
  await startVirtual(page)
  await completeStep(page, 1)
  await page.getByRole('button', { name: 'Check my step' }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await expect(page.getByText(/Step 2 of/)).toBeVisible()

  await page.getByTestId('bench-2d').scrollIntoViewIfNeeded()
  const bottle = page.getByTestId('bottle-extract')
  const cup = page.getByTestId('cup-cupA')
  const from = (await bottle.boundingBox())!
  const to = (await cup.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  // Over the middle of cup A, upright: it is only carried, nothing pours (P8-197).
  const over = { x: to.x + to.width / 2, y: to.y + to.height / 3 }
  await page.mouse.move(over.x, over.y, { steps: 8 })
  await page.waitForTimeout(500)
  await expect(page.getByText('Cup A: purple')).toHaveCount(0)
  // Hold still, then pull down: the stream falls into cup A and the engine pours.
  await page.mouse.move(over.x, over.y + 95, { steps: 4 })
  await expect(cup).toHaveAttribute('data-target', 'true')
  await expect(page.getByTestId('hand-stream')).toBeVisible()
  await expect(page.getByText('Cup A: purple')).toBeVisible()
  await page.mouse.up()
})

test('falls back to 2D when the WebGL context is lost', async ({ page }) => {
  await startVirtual(page)
  // three.js marks the canvas once its renderer is up: lose the context after that, not
  // while the renderer is still being made.
  await expect(page.locator('canvas[data-engine]')).toBeVisible({ timeout: 20_000 })
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  })
  await expect(page.getByRole('status').filter({ hasText: "3D isn't available" })).toBeVisible()
  await expect(page.getByTestId('bench-2d')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
})

test('a fast swipe across the cups knocks none over (P8-197)', async ({ page }) => {
  await disableWebGL(page)
  await startVirtual(page)
  await completeStep(page, 1)
  await page.getByRole('button', { name: 'Check my step' }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await expect(page.getByText(/Step 2 of/)).toBeVisible()
  await page.getByTestId('bench-2d').scrollIntoViewIfNeeded()

  const from = (await page.getByTestId('bottle-extract').boundingBox())!
  const a = (await page.getByTestId('cup-cupA').boundingBox())!
  const e = (await page.getByTestId('cup-cupE').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x - 10, a.y + a.height / 3, { steps: 3 })
  // A flick across the cups, far faster than a carry: carrying is always safe.
  await page.mouse.move(e.x + e.width + 10, e.y + e.height / 3, { steps: 4 })
  await page.mouse.up()
  await page.waitForTimeout(800)
  await expect(page.locator('[data-tipped="true"]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Stand Cup [A-E] up$/ })).toHaveCount(0)
})
