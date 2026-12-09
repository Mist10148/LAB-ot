// The Lab Book as a paper journal (P8-306) on a phone and a desktop, on the flag dev server
// (:5185, VITE_FEATURE_LAB_JOURNAL on, no class server). A fresh device has found nothing,
// so every entry is locked and the pictures do not depend on what was saved.
import { expect, test, type Page } from '@playwright/test'

const ORIGIN = 'http://localhost:5185'
const SIZES = [
  ['phone', { width: 375, height: 812 }],
  ['desktop', { width: 1440, height: 900 }],
] as const

async function openBook(page: Page) {
  await page.addInitScript(() => {
    const saved = JSON.parse(localStorage.getItem('sinag-settings') || '{"state":{},"version":2}')
    Object.assign(saved.state, { privacyAccepted: true, theme: 'light' })
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  })
  await page.goto(`${ORIGIN}/labbook`)
  await expect(page.getByTestId('journal')).toBeVisible()
}

const shot = async (page: Page, name: string) => {
  // Typing in the search box scrolls the page, which moves the fixed bars in a full-page shot.
  await page.evaluate(() => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    window.scrollTo(0, 0)
  })
  await page.waitForTimeout(500)
  await expect(page).toHaveScreenshot(name, { fullPage: true, animations: 'disabled' })
}

for (const [size, viewport] of SIZES) {
  test(`labbook cover and spread: ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openBook(page)
    await shot(page, `labbook-cover-${size}.png`)
    await page.getByRole('button', { name: 'Open the Lab Book' }).click()
    await expect(page.getByRole('heading', { name: 'Contents' })).toBeVisible()
    await shot(page, `labbook-spread-${size}.png`)
  })

  test(`labbook search and a locked page: ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openBook(page)
    await page.getByRole('button', { name: 'Open the Lab Book' }).click()
    await page.getByRole('searchbox').fill('vinegar')
    await expect(page.getByText(/\d+ pages? match/)).toBeVisible()
    await shot(page, `labbook-search-${size}.png`)
    await page
      .getByRole('button', { name: /^Go to .*vinegar/i })
      .first()
      .click()
    await expect(
      page.getByTestId('journal-page').filter({ hasText: 'Not found yet' }).first(),
    ).toBeVisible()
    await shot(page, `labbook-locked-${size}.png`)
  })
}

for (const [size, viewport] of SIZES)
  test(`labbook assistant, before the first question: ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openBook(page)
    await page.getByRole('button', { name: 'Lab assistant' }).click()
    await expect(page.getByTestId('lab-assistant-context')).toContainText('Nothing found yet.')
    await page.waitForTimeout(500)
    await expect(page).toHaveScreenshot(`labbook-assistant-${size}.png`, { animations: 'disabled' })
  })
