// Hand mode (P8-179–181) in the test build that has VITE_FEATURE_HAND_TRACKING on (port
// 4175, playwright.config.ts). Chromium's fake camera shows a test pattern, not a hand, so
// this checks the real runtime end to end — front camera, MediaPipe wasm and model served
// by LAB-ot, the panel and its coaching, stopping — and that a phone too slow for it (a CI
// runner on software rendering may be) falls back to Touch & mouse with a note. What a real
// hand does is tested on synthetic poses (hand.test.ts) and on real phones (bench-ux-research.md).
import { expect, test } from '@playwright/test'
import { FAKE_CAMERA } from './browserArgs'
import { trackErrors } from './helpers'
import { startVirtual } from './lesson'

trackErrors()
test.use({
  baseURL: 'http://localhost:4175',
  permissions: ['camera'],
  launchOptions: { args: [...FAKE_CAMERA] },
})
test.describe.configure({ timeout: 120_000 })

async function chooseMode(page: import('@playwright/test').Page, name: string) {
  await page.getByRole('button', { name: 'Bench tools' }).click()
  const sheet = page.getByRole('dialog', { name: 'Bench tools' })
  await sheet
    .getByRole('group', { name: 'How you work the bench' })
    .getByRole('button', { name, exact: true })
    .click()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
}

test('Hand mode loads on the device, coaches, and stops back to Touch & mouse', async ({
  page,
}) => {
  await startVirtual(page)
  await chooseMode(page, 'Hand')
  const panel = page.getByTestId('hand-panel')
  await expect(panel).toBeVisible()
  // The model and wasm come from this site, never a CDN.
  const outside: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.hostname !== 'localhost') outside.push(u.hostname)
  })
  const ready = panel.getByText(/Show one hand to the camera/)
  const tooSlow = page.getByText(/Hand mode is too slow on this phone/)
  await expect(ready.or(tooSlow)).toBeVisible({ timeout: 90_000 })
  expect(outside).toEqual([])
  if (await ready.isVisible()) {
    await panel.getByRole('button', { name: 'Stop Hand mode' }).click()
  }
  // Either way the bench is on Touch & mouse again, and the panel and camera are gone.
  await expect(panel).toHaveCount(0)
  await page.getByRole('button', { name: 'Bench tools' }).click()
  await expect(
    page
      .getByRole('dialog', { name: 'Bench tools' })
      .getByRole('button', { name: 'Touch & mouse', pressed: true }),
  ).toBeVisible()
})
