// Mistakes on the Virtual bench are named, can be fixed on the bench, and cannot be ticked
// past (P8-245 to P8-247). Separate Sand, Salt, and Water, 2D bench so it runs anywhere.
import { expect, test, type Page } from '@playwright/test'
import { open } from './helpers'

async function toMixStep(page: Page) {
  await open(page, '/lessons/separating-mixtures')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Step 1 of 8')).toBeVisible({ timeout: 30_000 })
  const main = page.locator('main')
  for (const t of await main
    .locator('button[aria-pressed="false"]:not([data-bench-view] *)')
    .elementHandles())
    if (await t.isVisible()) await t.click()
  await page.getByRole('button', { name: 'Check my step' }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await expect(page.getByText('Step 2 of 8')).toBeVisible()
}

test('too much water is named, blocks the step, and starting again fixes it', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    const raw = localStorage.getItem('sinag-settings')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
    saved.state = { ...saved.state, benchView: '2d' }
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  })
  await toMixStep(page)
  const main = page.locator('main')
  const pourWater = main.getByRole('button', { name: /^Pour into Cup A/ })
  await pourWater.click()
  await expect(page.getByTestId('bench-coach')).toBeEmpty()
  await pourWater.click()
  await expect(page.getByTestId('bench-coach')).toContainText('Cup A has too much water')
  // The same sentence is on the bench itself: a floating phrase, and the hint line.
  await expect(page.getByTestId('bench-toast')).toContainText('too much water')
  await expect(page.getByTestId('bench-hint')).toContainText('too much water')
  // A ticked box cannot carry the step over the mistake.
  for (const t of await main
    .locator('button[aria-pressed="false"]:not([data-bench-view] *)')
    .elementHandles())
    if (await t.isVisible()) await t.click()
  await page.getByRole('button', { name: 'Check my step' }).click()
  await expect(page.getByRole('button', { name: /^Next/ })).toHaveCount(0)
  // Starting the step again puts the bench back.
  await page.getByRole('button', { name: 'Restart step' }).click()
  await expect(page.getByTestId('bench-coach')).toBeEmpty()
  await expect(page.getByText(/too much water/)).toHaveCount(0)
  await pourWater.click()
  await expect(page.getByTestId('bench-coach')).toBeEmpty()
})

test('the stir button stays grey until the amounts are right, and the step needs it', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    const raw = localStorage.getItem('sinag-settings')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
    saved.state = { ...saved.state, benchView: '2d' }
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  })
  await toMixStep(page)
  const main = page.locator('main')
  const stir = page.getByTestId('bench-stir')
  await expect(stir).toBeDisabled()
  await main.getByRole('button', { name: /^Pour into Cup A/ }).click()
  await expect(stir).toBeDisabled()
  await main.getByRole('radio', { name: /sand/i }).click()
  await main.getByRole('button', { name: /^Spoon into Cup A/ }).click()
  await main.getByRole('radio', { name: /salt/i }).click()
  await main.getByRole('button', { name: /^Spoon into Cup A/ }).click()
  await expect(stir).toBeEnabled()
  // Everything is in but not stirred: ticking the box and checking still does not pass.
  for (const t of await main
    .locator('button[aria-pressed="false"]:not([data-bench-view] *)')
    .elementHandles())
    if (await t.isVisible()) await t.click()
  const ok = main.getByRole('button', { name: /I understand/ })
  for (let i = await ok.count(); i > 0; i--) await ok.first().click()
  await page.getByRole('button', { name: 'Check my step' }).click()
  await expect(page.getByRole('button', { name: /^Next/ })).toHaveCount(0)
  // Stirring shows the spoon, and then the step can be checked.
  await stir.click()
  await expect(page.getByTestId('stir')).toBeVisible()
  await page.getByRole('button', { name: 'Check my step' }).click()
  await expect(page.getByRole('button', { name: /^Next/ })).toBeVisible()
})

test('a spill must be wiped before the step can go on, even with every amount right', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    const raw = localStorage.getItem('sinag-settings')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
    saved.state = { ...saved.state, benchView: '2d' }
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  })
  await toMixStep(page)
  const main = page.locator('main')
  // Tip the water bottle where no cup is within reach: the stream lands on the tray. The
  // reach is 100 mm beyond a rim (B-217), so carry the bottle left, away from the cups,
  // before tipping: tipped where it stands, its mouth is over Cup A's zone (B-226).
  const bottle = (await page.getByTestId('bottle-water').boundingBox())!
  const at = { x: bottle.x + bottle.width / 2, y: bottle.y + bottle.height / 2 }
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x - 60, at.y, { steps: 8 })
  await page.waitForTimeout(450)
  await page.mouse.move(at.x - 60, at.y + 95, { steps: 4 })
  await page.waitForTimeout(1200)
  await page.mouse.up()
  await expect(page.getByTestId('puddle')).toBeVisible()
  await expect(page.getByText('Wipe up the spill first')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Check my step' })).toBeDisabled()
  // Clicking the blotch wipes it and the step can be checked again.
  await page.getByTestId('puddle').click()
  await expect(page.getByTestId('puddle')).toHaveCount(0)
  await expect(page.getByText('Wipe up the spill first')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Check my step' })).toBeEnabled()
  void main
})
