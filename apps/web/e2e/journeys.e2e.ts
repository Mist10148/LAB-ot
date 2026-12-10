// More journeys (P8-06): the Finder with hand-ticked
// materials leading to a lesson, the mini-games, the Lab Almanac and a new lesson.
import { expect, test } from '@playwright/test'
import { completePrep, contrast, noHorizontalScroll, open, trackErrors } from './helpers'

trackErrors()

test('hand-ticked materials make red cabbage ready, with an unlock suggestion', async ({
  page,
}) => {
  await open(page, '/finder')
  await page.getByText("Add items the camera can't see").click()
  for (const name of [
    'Clear cup or glass',
    'Red cabbage (extract)',
    'Vinegar',
    'Baking soda',
    'Clean water',
  ])
    await page.getByRole('button', { name, exact: true }).click()
  const ready = page.locator('section', { has: page.getByRole('heading', { name: /Ready now/ }) })
  await expect(ready.getByText('Natural pH indicator: red cabbage')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Get one more thing' })).toBeVisible()
  await noHorizontalScroll(page)
  await ready
    .getByRole('link', { name: /Start lesson/ })
    .first()
    .click()
  await expect(page).toHaveURL(/\/lessons\/red-cabbage-ph/)
})

test('Safe or Not? explains every answer and finishes a round', async ({ page }) => {
  await open(page, '/games/safe-or-not')
  for (let i = 0; i < 6; i++) {
    await page
      .getByRole('button', { name: /^(Safe|Not safe)$/ })
      .first()
      .click()
    await expect(page.getByRole('status').filter({ hasText: /right|Not quite/ })).toBeVisible()
    await page.getByRole('button', { name: /Next|See result/ }).click()
  }
  await expect(page.getByRole('heading', { name: /of 6 right/ })).toBeVisible()
  await noHorizontalScroll(page)
  await contrast(page)
})

// Today's Lab Book page: the journal flag (on by default since P8-331) is off on 4174.
test.describe('with the Lab Book journal off', () => {
  test.use({ baseURL: 'http://localhost:4174' })

  test('Lab Book and Colour Detective fit the screen', async ({ page }) => {
    // The old Almanac link still opens the Lab Book (P8-189).
    await open(page, '/almanac')
    await expect(page).toHaveURL(/\/labbook$/)
    await expect(page.getByRole('heading', { name: /Lab Book/ })).toBeVisible()
    await expect(page.getByText(/of \d+ materials found/)).toBeVisible()
    await noHorizontalScroll(page)
    await page.getByRole('tab', { name: /Tools/ }).click()
    await expect(page.getByText(/of \d+ tools found/)).toBeVisible()
    await noHorizontalScroll(page)
    await open(page, '/games/colour-detective')
    await expect(page.getByText('Which colour will red cabbage indicator turn?')).toBeVisible()
    await noHorizontalScroll(page)
    await contrast(page)
  })
})

test('a new lesson starts in Improvised mode', async ({ page }) => {
  await open(page, '/lessons/magnet-properties')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
  // Improvised asks what the group has first (P5-12).
  await expect(page.getByText(/substitutes this lesson allows/).first()).toBeVisible()
  await noHorizontalScroll(page)
  await completePrep(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await noHorizontalScroll(page)
})
