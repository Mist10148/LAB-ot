// The Real-lab sandbox with a fake camera (P8-78), as camera.e2e.ts does for the Finder,
// against the build with Sandbox mode on (port 4175).
import { expect, test } from '@playwright/test'
import { FAKE_CAMERA } from './browserArgs'
import { open, trackErrors } from './helpers'

trackErrors()
test.use({
  baseURL: 'http://localhost:4175',
  permissions: ['camera'],
  launchOptions: { args: [...FAKE_CAMERA] },
})
// The detector's models load slowly when three viewports run at once.
test.setTimeout(90_000)

test('scans the table, takes corrections by hand and reports a pour honestly', async ({ page }) => {
  await open(page, '/sandbox/real')
  await page.getByRole('button', { name: 'Scan table' }).click()
  await expect
    .poll(() => page.evaluate(() => (document.querySelector('video')?.readyState ?? 0) >= 2), {
      timeout: 20_000,
    })
    .toBe(true)
  await expect(page.getByText(/(WASM|WEBGPU) · \d+ ms/)).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Stop scanning' }).click()
  // The synthetic stream shows no materials: the group adds them by hand.
  await page.getByText("Add items the camera can't see").click()
  await page
    .getByRole('button', { name: /^.?\s*Vinegar$/ })
    .first()
    .click()
  await expect(page.getByText(/Explored:.*Vinegar/)).toBeVisible()
  await page.getByRole('combobox', { name: 'I poured' }).selectOption('vinegar')
  await page.getByRole('button', { name: 'Record it' }).click()
  await expect(page.getByText(/Saved\. Pour something else/)).toBeVisible()
  await expect(page.getByText(/never claims to have seen/)).toBeVisible()
})
