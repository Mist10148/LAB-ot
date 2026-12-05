// The 2D bench and the fallback from 3D (P8-14 to P8-16).
import { expect, test, type Page } from '@playwright/test'
import { open, trackErrors } from './helpers'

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

async function startVirtual(page: Page) {
  await open(page, '/lessons/red-cabbage-ph')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
}

/** Cups each red-cabbage step pours into (step number → cup letters). */
const POURS: Record<number, string[]> = {
  2: ['A', 'B', 'C', 'D', 'E'],
  5: ['A'],
  6: ['B'],
  7: ['C'],
  8: ['D'],
  9: ['E'],
}

async function stepNumber(page: Page) {
  const text = await page
    .getByText(/Step \d+ of \d+/)
    .first()
    .textContent()
  return Number(/Step (\d+)/.exec(text ?? '')?.[1])
}

/** Do what one step asks, the way a group would with the keyboard-friendly controls. */
async function completeStep(page: Page, n: number) {
  const main = page.locator('main')
  for (const name of [/I understand/, /confirm done/]) {
    const buttons = main.getByRole('button', { name })
    for (let i = await buttons.count(); i > 0; i--) await buttons.first().click()
  }
  // Self-reports, predictions and reflection options are pressed-state toggles. Press
  // each one that starts unpressed once: every picker ends with an answer.
  // Element handles, not nth() locators: a pressed toggle drops out of the selector.
  for (const toggle of await main.locator('button[aria-pressed="false"]').elementHandles())
    if (await toggle.isVisible()) await toggle.click()
  for (const box of await main.locator('textarea').all())
    await box.fill('The colour shows if a liquid is an acid or a base.')
  const submit = main.getByRole('button', { name: 'Submit answers' })
  if (await submit.isVisible()) await submit.click()
  for (const cup of POURS[n] ?? [])
    await main.getByRole('button', { name: `Pour into Cup ${cup}` }).click()
  const read = main.getByRole('button', { name: /Read colours/ })
  if (await read.isVisible()) await read.click()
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

  const bottle = page.getByTestId('bottle-extract')
  const cup = page.getByTestId('cup-cupA')
  const from = (await bottle.boundingBox())!
  const to = (await cup.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y - 30, { steps: 8 })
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
