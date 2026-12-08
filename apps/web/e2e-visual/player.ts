// Shared steps for the player snapshots (layout.visual.ts, tray.visual.ts).
import { expect, type Page } from '@playwright/test'

/** Open the red-cabbage lesson in Virtual mode on step 2 (five cups), with `settings`. */
export async function toBenchStep(page: Page, settings: Record<string, unknown> = {}) {
  await page.addInitScript((extra) => {
    if (localStorage.getItem('sinag-settings')) return
    localStorage.setItem(
      'sinag-settings',
      JSON.stringify({ state: { privacyAccepted: true, benchView: '2d', ...extra }, version: 2 }),
    )
    localStorage.setItem('sinag-adult-check', JSON.stringify({ 'red-cabbage-ph': 'yes' }))
  }, settings)
  await page.goto('/lessons/red-cabbage-ph')
  // The "New in your Lab Book" note comes and goes on a timer, so keep it out of the pixels.
  await page.addStyleTag({ content: '[data-testid="toaster"] { visibility: hidden }' })
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
  // Step 1 has the safety note; step 2 pours the extract (the bench with five cups).
  for (const b of await page.getByRole('button', { name: /I understand/ }).all()) await b.click()
  for (const t of await page.locator('main button[aria-pressed="false"]').all())
    if (await t.isVisible()) await t.click()
  await page.getByRole('button', { name: /^(Check my step)/ }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
}
