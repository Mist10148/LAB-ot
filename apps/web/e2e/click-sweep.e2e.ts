// Round 3 click sweep: moving between the main pages keeps the app on one document,
// changes what is on screen, never flashes a blank "…" placeholder, and the More sheet
// closes before the next page shows. A slim version of the crawler used for the round 3
// report (docs/plans/ui-ux-round-2-report.md, "Round 3").
import { expect, test } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()

/** Records any "…" placeholder that appears while a page changes. */
async function watchPlaceholders(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __flashes: string[] }
    w.__flashes = []
    new MutationObserver(() => {
      for (const el of document.querySelectorAll('main p'))
        if (el.textContent?.trim() === '…') w.__flashes.push(location.pathname)
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
}

test('the main nav moves between pages without a reload or a blank flash', async ({
  page,
}, info) => {
  // The full nav bar is the laptop's (fine pointer); touch screens keep most pages in More.
  test.skip(info.project.name !== 'desktop', 'laptop nav bar')
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const origin = await page.evaluate(() => performance.timeOrigin)
  await watchPlaceholders(page)
  const nav = page.getByRole('navigation').first()
  for (const name of ['Lessons', 'Missions', 'Lab Book', 'Badges', 'Games', 'Home']) {
    const before = await page.getByRole('heading', { level: 1 }).first().textContent()
    await nav.getByRole('link', { name, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 }).first()).not.toHaveText(before ?? '')
  }
  // Still the same document: the nav never reloaded the app.
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin)
  expect(
    await page.evaluate(() => (window as unknown as { __flashes: string[] }).__flashes),
  ).toEqual([])
})

test('on a phone the More sheet is gone when the next page shows', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await open(page, '/lessons')
  await page.getByRole('button', { name: 'More' }).click()
  const sheet = page.getByRole('dialog', { name: 'More' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
})
