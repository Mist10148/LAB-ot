// Main journeys at every viewport (P8-06): navigation, a virtual lesson, Challenge Mode,
// the teacher demo dashboard, no horizontal scroll, no console errors, colour contrast.
import { expect, test } from '@playwright/test'
import { contrast, noHorizontalScroll, open, trackErrors } from './helpers'

trackErrors()

// The first-run card is what people get with the welcome page off (on by default since
// P8-331; the welcome page itself is welcome.e2e.ts): the 4174 build has the flags off.
test.describe('with the welcome page off', () => {
  test.use({ baseURL: 'http://localhost:4174' })

  test('first launch shows the privacy notice once', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('dialog', { name: 'Before we start' })).toBeVisible()
    await page.getByRole('button', { name: "OK, let's start" }).click()
    await page.reload()
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('first launch: a class with a code goes straight to Join', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'We have a class code' }).click()
    await expect(page).toHaveURL(/\/join$/)
    await expect(page.getByRole('dialog')).toBeHidden()
  })
})

test('home, missions and badges', async ({ page }, info) => {
  await open(page, '/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await noHorizontalScroll(page)
  await contrast(page)
  await page.screenshot({ path: info.outputPath('home.png'), fullPage: true })

  await open(page, '/missions')
  await expect(page.getByRole('heading', { name: 'Missions', level: 1 })).toBeVisible()
  await noHorizontalScroll(page)

  await open(page, '/badges')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await noHorizontalScroll(page)
})

test('virtual lesson: start and check the first step', async ({ page }, info) => {
  await open(page, '/lessons/red-cabbage-ph', { bench3d: true })
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
  await expect(page.getByRole('heading', { name: 'Set up five cups' })).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 })
  await noHorizontalScroll(page)
  await page.screenshot({ path: info.outputPath('player.png') })
})

test('lesson player: no back button on the first step, and Leave returns to the lesson', async ({
  page,
}) => {
  await open(page, '/lessons/red-cabbage-ph')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByRole('heading', { name: 'Set up five cups' })).toBeVisible()
  // Nothing to go back to on step 1, so no inactive arrow is shown.
  await expect(page.getByRole('button', { name: 'Previous step' })).toHaveCount(0)
  await page.getByRole('button', { name: /^Leave/ }).click()
  await expect(page).toHaveURL(/\/lessons\/red-cabbage-ph$/)
  await expect(page.getByRole('heading', { name: /Red Cabbage/ })).toBeVisible()
})

test('shows a useful message when an AR session cannot start', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'xr', {
      configurable: true,
      value: {
        isSessionSupported: async () => true,
        requestSession: async () => {
          throw new Error('AR unavailable')
        },
        addEventListener: () => {},
        removeEventListener: () => {},
      },
    })
  })
  await open(page, '/lessons/red-cabbage-ph', { bench3d: true })
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await page.getByRole('button', { name: 'Place on desk (AR)' }).click({ timeout: 20_000 })
  await expect(page.getByRole('alert').first()).toContainText('Surface-tracked AR is unavailable')
  await expect(page.getByRole('button', { name: 'Turn off camera overlay' })).toBeVisible()
})

test('bug hunt opens from the mission path', async ({ page }) => {
  await open(page, '/challenge/red-cabbage-ph/messy-table')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await noHorizontalScroll(page)
})

test('teacher demo dashboard', async ({ page }, info) => {
  await open(page, '/teacher')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await noHorizontalScroll(page)
  await page.screenshot({ path: info.outputPath('teacher.png'), fullPage: true })
})

test('lessons, settings and kit guide fit the screen', async ({ page }) => {
  for (const path of ['/lessons', '/settings', '/lessons/red-cabbage-ph/kit', '/print', '/join']) {
    await open(page, path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await noHorizontalScroll(page)
  }
})

test('the lesson list shows every bundled lesson, including the starch test', async ({ page }) => {
  await open(page, '/lessons')
  for (const title of [
    'Natural pH Indicator: Red Cabbage',
    'Baking Soda Balloon',
    'Starch Test with Iodine',
  ])
    await expect(page.getByText(title, { exact: true }).first()).toBeVisible()
})
