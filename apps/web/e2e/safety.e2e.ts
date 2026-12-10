// Revision 2 journeys: the Finder's dangerous-combination check, the Never Mix game, the
// weekly Limited Kit Challenge and the circuit board in the simple-circuits lesson.
import { expect, test, type Page } from '@playwright/test'
import { contrast, noHorizontalScroll, open, trackErrors } from './helpers'

trackErrors()

test('the Finder warns when bleach and vinegar are both on the table', async ({ page }) => {
  await open(page, '/finder')
  await page.getByText("Add items the camera can't see").click()
  await page.getByRole('button', { name: 'Vinegar', exact: true }).click()
  const card = page.locator('section, div', {
    has: page.getByRole('heading', { name: /Safety check/ }),
  })
  await card
    .getByRole('button', { name: /Bleach/ })
    .first()
    .click()
  await expect(page.getByText(/Never mix .* chlorine gas/).first()).toBeVisible()
  await noHorizontalScroll(page)
})

test('Never Mix explains every pair and finishes a round', async ({ page }) => {
  await open(page, '/games/never-mix')
  for (let i = 0; i < 6; i++) {
    await page
      .getByRole('button', { name: /^(Safe to mix|Never mix)$/ })
      .first()
      .click()
    await expect(page.getByRole('status').filter({ hasText: /right|Not quite/ })).toBeVisible()
    await page.getByRole('button', { name: /Next|See result/ }).click()
  }
  await expect(page.getByRole('heading', { name: /of 6 right/ })).toBeVisible()
  await noHorizontalScroll(page)
  await contrast(page)
})

test('the Limited Kit Challenge deals a kit and asks its questions', async ({ page }) => {
  await open(page, '/kit')
  await expect(page.getByRole('heading', { name: /Kit for the week of/ })).toBeVisible()
  // Two or three questions, depending on the week's deal (the substitute one needs a match).
  const result = page.getByRole('heading', { name: /of \d right/ })
  for (let i = 0; i < 3 && !(await result.isVisible()); i++) {
    // Option buttons are the ones with aria-pressed (inside main; EN/FIL also have it).
    await page.locator('main button[aria-pressed]').first().click()
    await expect(page.getByRole('status').filter({ hasText: /right|Not quite/ })).toBeVisible()
    await page.getByRole('button', { name: /Next|See result/ }).click()
  }
  await expect(result).toBeVisible()
  await expect(page.getByText('Experiments this kit allows:')).toBeVisible()
  await noHorizontalScroll(page)
})

/** Do whatever the current step asks: acknowledge notes, confirm reports, predict, check. */
async function finishStep(page: Page) {
  const next = page.getByRole('button', { name: 'Next', exact: true })
  // Confirmations render only after the safety notes are acknowledged, so go round again.
  const ready = async () => (await next.isVisible()) && (await next.isEnabled())
  for (let round = 0; round < 4 && !(await ready()); round++) {
    for (const b of await page.getByRole('button', { name: 'I understand' }).all())
      if (await b.isVisible()) await b.click()
    // Only the step's own toggles: the header also has pressed-state buttons (EN/FIL).
    for (const b of await page.locator('main button[aria-pressed="false"]').all())
      if (await b.isVisible()) await b.click().catch(() => {})
    const check = page.getByRole('button', { name: 'Check my step' })
    if (await check.isVisible()) await check.click()
    await expect(next)
      .toBeEnabled({ timeout: 2_000 })
      .catch(() => {})
  }
  await next.click()
}

test('circuits lesson: the board lights the bulb and ticks the step', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page, '/lessons/simple-circuits')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
  // Exact: the lesson's title ("Light the Bulb: Simple Circuits") can still be on screen
  // while the player loads.
  const target = page.getByRole('heading', { name: 'Light the bulb', exact: true })
  for (let i = 0; i < 4 && !(await target.isVisible()); i++) await finishStep(page)
  await expect(target).toBeVisible()

  await page.getByRole('button', { name: 'I understand' }).click()
  const gap = (from: string, to: string) =>
    page.getByRole('button', { name: new RegExp(`^Gap ${from} to ${to}:`) })
  await page.getByRole('radio', { name: 'Battery' }).click()
  await gap('1.1', '1.2').click()
  await page.getByRole('radio', { name: 'Bulb' }).click()
  await gap('1.2', '2.2').click()
  await page.getByRole('radio', { name: 'Wire' }).click()
  await gap('2.1', '2.2').click()
  await gap('1.1', '2.1').click()
  await expect(page.getByText('The loop is closed and the bulb glows.')).toBeVisible()
  // The solver ticked the step's report, so the check passes.
  await expect(page.getByRole('button', { name: /The bulb lights up/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await noHorizontalScroll(page)
})
