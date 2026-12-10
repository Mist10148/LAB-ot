// Sandbox mode (P8-78, docs/plans/sandbox-mode.md §10) against the default production build
// (port 4173), where the sandbox is on since P8-114. Only the Paper Mode case uses the
// build with Paper Mode on (port 4175, playwright.config.ts), and the off case the 4174 build;
// Paper Mode is on by default since P8-331.
import { expect, test, type Page } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()

// The 2D bench, as on a low-end phone: the 3D path is covered by the lesson tests, and
// software WebGL on the test runner needs ~10 s to settle after the 3D bench loads.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('sinag-settings'))
      localStorage.setItem(
        'sinag-settings',
        JSON.stringify({ state: { benchView: '2d' }, version: 3 }),
      )
  })
})

const put = (page: Page, name: string) =>
  page.getByRole('button', { name: `Put ${name} on the bench`, exact: true }).click()

/** Pour with the bench's buttons: choose the source, then "Pour into …". */
async function pour(page: Page, source: RegExp, cup: string) {
  await page.getByRole('radiogroup').getByRole('radio', { name: source }).first().click()
  await page
    .getByRole('button', { name: new RegExp(`Pour into Cup ${cup}`) })
    .first()
    .click()
}

test('Virtual sandbox: put materials on the bench, mix, see the result and the guide', async ({
  page,
}) => {
  await open(page, '/sandbox')
  await page.getByRole('radio', { name: /Virtual sandbox/ }).click()
  await page.getByRole('button', { name: 'Open the sandbox' }).click()
  await expect(page).toHaveURL(/\/sandbox\/virtual$/)
  await page.getByRole('button', { name: 'Yes, an adult is here' }).click()
  await put(page, 'Clear plastic cup')
  await put(page, 'Clear plastic cup')
  await put(page, 'Red cabbage extract')
  await put(page, 'Vinegar')
  await put(page, 'Baking soda solution')
  await pour(page, /Red cabbage extract/, 'A')
  await pour(page, /Vinegar/, 'A')
  await expect(page.getByRole('status').filter({ hasText: /is now Pink-red/ })).toBeVisible()
  await pour(page, /Red cabbage extract/, 'B')
  await pour(page, /Baking soda solution/, 'B')
  const guide = page.getByRole('complementary', { name: /It looks like you're trying/ })
  await expect(guide).toContainText('Natural pH indicator')
  await guide.getByRole('button', { name: 'Next step' }).click()
  await expect(guide).toContainText(/in a cup with Red cabbage extract/)
  await expect(page.getByText(/Found: Natural pH indicator/)).toBeVisible()
})

test('a dangerous pair is blocked in the Virtual sandbox, with the reason', async ({ page }) => {
  await open(page, '/sandbox/virtual')
  await put(page, 'Clear plastic cup')
  await put(page, 'Vinegar')
  await put(page, 'Bleach (Zonrox, Clorox)')
  await pour(page, /Vinegar/, 'A')
  await pour(page, /Bleach/, 'A')
  const stop = page.getByRole('alert').filter({ hasText: 'Stop: never mix these' })
  await expect(stop).toContainText('chlorine gas')
  await expect(stop).toContainText('LAB-ot did not pour it.')
})

test.describe('with Paper Mode on', () => {
  test.use({ baseURL: 'http://localhost:4175' })
  test('Paper Mode is offered under Virtual when its flag is on', async ({ page }) => {
    await open(page, '/sandbox')
    await page.getByRole('link', { name: /Paper Mode: / }).click()
    await expect(page).toHaveURL(/\/lessons\/separating-mixtures\?paper=1$/)
  })
})

test('Paper Mode is offered in a default build (on since P8-331)', async ({ page }) => {
  await open(page, '/sandbox')
  await expect(page.getByRole('link', { name: /Paper Mode: / })).toBeVisible()
})

test.describe('with Paper Mode off', () => {
  test.use({ baseURL: 'http://localhost:4174' })
  test('Paper Mode is not offered', async ({ page }) => {
    await open(page, '/sandbox')
    await expect(page.getByRole('radio', { name: /Virtual sandbox/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Paper Mode: / })).toHaveCount(0)
  })
})
