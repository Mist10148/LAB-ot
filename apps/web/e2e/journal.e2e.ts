// The Lab Book as a paper journal (P8-301 to P8-306) in the flag build (port 4175, where
// VITE_FEATURE_LAB_JOURNAL is on). The default build keeps the old Lab Book: labbook.e2e.ts.
import { expect, test } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()
test.use({ baseURL: 'http://localhost:4175' })

test('the cover opens to the contents, and pages turn by key, button and swipe', async ({
  page,
}) => {
  await open(page, '/labbook')
  const book = page.getByTestId('journal')
  await expect(book.getByRole('heading', { name: /Lab Book/ }).first()).toBeVisible()
  await book.getByRole('button', { name: 'Open the Lab Book' }).click()
  await expect(book.getByRole('heading', { name: 'Contents' })).toBeVisible()
  const status = page.getByText(/^Page \d+ of \d+$/)
  const pageNo = async () => Number(/Page (\d+)/.exec((await status.textContent()) ?? '')?.[1])
  const before = await pageNo()
  await page.keyboard.press('ArrowRight')
  await expect.poll(pageNo).toBeGreaterThan(before)
  const afterKey = await pageNo()
  await page.getByRole('button', { name: 'Previous page' }).click()
  await expect.poll(pageNo).toBeLessThan(afterKey)
  // A swipe to the left turns forward.
  const box = (await book.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * 0.8, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.2, y, { steps: 6 })
  await page.mouse.up()
  await expect.poll(pageNo).toBeGreaterThan(before)
})

test('search jumps to a page, and a page not found yet is pencilled with its hint', async ({
  page,
}) => {
  await open(page, '/labbook')
  await page.getByRole('button', { name: 'Open the Lab Book' }).click()
  await page.getByRole('searchbox').fill('vinegar')
  await expect(page.getByText(/\d+ pages? match/)).toBeVisible()
  await page
    .getByRole('button', { name: /^Go to .*vinegar/i })
    .first()
    .click()
  const entry = page
    .getByTestId('journal-page')
    .filter({ hasText: /vinegar/i })
    .first()
  await expect(entry).toBeVisible()
  // A fresh device has found nothing: the page is locked, with how to add it.
  await expect(entry.getByText('Not found yet')).toBeVisible()
  await expect(entry.getByText(/to add this page/)).toBeVisible()
})

test('the ribbons are tabs that jump to their section', async ({ page }) => {
  await open(page, '/labbook')
  const tabs = page.getByRole('tablist', { name: 'Lab Book sections' })
  await expect(tabs.getByRole('tab')).toHaveCount(3)
  await tabs.getByRole('tab').nth(1).click()
  await expect(tabs.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true')
})
