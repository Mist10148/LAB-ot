// The lesson player at three sizes (P8-168, docs/plans/bench-ux-research.md §2): phone
// portrait, phone landscape and a tablet on its side, on the 2D bench so the pixels do not
// depend on WebGL. New in P8-168; update with --update-snapshots after an intended change.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  ['phone-portrait', { width: 412, height: 915 }],
  ['phone-landscape', { width: 915, height: 412 }],
  ['tablet', { width: 1138, height: 712 }],
] as const

async function toBenchStep(page: Page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('sinag-settings')) return
    localStorage.setItem(
      'sinag-settings',
      JSON.stringify({ state: { privacyAccepted: true, benchView: '2d' }, version: 2 }),
    )
    localStorage.setItem('sinag-adult-check', JSON.stringify({ 'red-cabbage-ph': 'yes' }))
  })
  await page.goto('/lessons/red-cabbage-ph')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
  // Step 1 has the safety note; step 2 pours the extract (the bench with five cups).
  for (const b of await page.getByRole('button', { name: /I understand/ }).all()) await b.click()
  for (const t of await page.locator('main button[aria-pressed="false"]').all())
    if (await t.isVisible()) await t.click()
  await page.getByRole('button', { name: /^(Check my step)/ }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await expect(page.getByTestId('bench-2d')).toBeVisible()
}

for (const [name, size] of SIZES)
  test(`player layout: ${name}`, async ({ page }) => {
    await page.setViewportSize(size)
    await toBenchStep(page)
    await page.waitForTimeout(800)
    await expect(page).toHaveScreenshot(`layout-${name}.png`)
  })
