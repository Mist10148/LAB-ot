// Walk the red-cabbage virtual lesson the way a group would, with the accessible controls.
import { expect, type Page } from '@playwright/test'
import { open } from './helpers'

export async function startVirtual(page: Page) {
  // The 3D bench where WebGL works (without it the bench is 2D whatever the setting).
  await open(page, '/lessons/red-cabbage-ph', { bench3d: true })
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
}

/** Cups each red-cabbage step pours into (step number → cup letters). */
export const POURS: Record<number, string[]> = {
  2: ['A', 'B', 'C', 'D', 'E'],
  5: ['A'],
  6: ['B'],
  7: ['C'],
  8: ['D'],
  9: ['E'],
}

export async function stepNumber(page: Page) {
  const text = await page
    .getByText(/Step \d+ of \d+/)
    .first()
    .textContent()
  return Number(/Step (\d+)/.exec(text ?? '')?.[1])
}

/** Do what one step asks, the way a group would with the keyboard-friendly controls.
 *  `cups` overrides the cups to pour into (for a step that already has some pours). */
export async function completeStep(page: Page, n: number, cups = POURS[n] ?? []) {
  const main = page.locator('main')
  for (const name of [/I understand/, /confirm done/]) {
    const buttons = main.getByRole('button', { name })
    for (let i = await buttons.count(); i > 0; i--) await buttons.first().click()
  }
  // Self-reports, predictions and reflection options are pressed-state toggles. Press
  // each one that starts unpressed once: every picker ends with an answer.
  // Element handles, not nth() locators: a pressed toggle drops out of the selector.
  for (const toggle of await main
    // Not the bench's own toggles (touch controls, 2D/3D).
    .locator('button[aria-pressed="false"]:not([data-bench-view] *)')
    .elementHandles())
    if (await toggle.isVisible()) await toggle.click()
  for (const box of await main.locator('textarea').all())
    await box.fill('The colour shows if a liquid is an acid or a base.')
  const submit = main.getByRole('button', { name: 'Submit answers' })
  if (await submit.isVisible()) await submit.click()
  for (const cup of cups) await main.getByRole('button', { name: `Pour into Cup ${cup}` }).click()
  const read = main.getByRole('button', { name: /Read colours/ })
  if (await read.isVisible()) await read.click()
}

/** Pass steps 1..n-1 so the lesson stands on step n. */
export async function goToStep(page: Page, n: number) {
  for (let guard = 0; guard < 20 && (await stepNumber(page)) < n; guard++) {
    const at = await stepNumber(page)
    await completeStep(page, at)
    const check = page.getByRole('button', { name: 'Check my step' })
    if (await check.isVisible()) await check.click()
    const next = page.getByRole('button', { name: /^(Next|Finish)/ })
    await expect(next, `step ${at} should pass`).toBeEnabled({ timeout: 10_000 })
    await next.click()
    await expect.poll(() => stepNumber(page)).not.toBe(at)
  }
}
