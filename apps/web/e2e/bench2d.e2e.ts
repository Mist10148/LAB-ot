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
})

test('pours by dragging a bottle on the 2D bench', async ({ page }) => {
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
  // Over the middle of cup A: the bottle tips and its spout reaches the mouth.
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 3, { steps: 8 })
  await expect(cup).toHaveAttribute('data-target', 'true')
  await page.mouse.up()
  await expect(page.getByText('Cup A: purple')).toBeVisible()
})

test('falls back to 2D when the WebGL context is lost', async ({ page }) => {
  await startVirtual(page)
  await expect(page.locator('canvas')).toBeVisible({ timeout: 20_000 })
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  })
  await expect(page.getByRole('status').filter({ hasText: "3D isn't available" })).toBeVisible()
  await expect(page.getByTestId('bench-2d')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
})
