// Hand mode over the camera overlay (P8-295 to P8-299) in the flag build (port 4175, Hand
// and the full-screen camera on). The fake camera plays the printed mat, so the tray
// anchors; it shows no hand, so this checks the wiring end to end: the hand model reads
// the overlay's video (no front-camera panel), coaches, loads only from this site, and
// stops back to Touch & mouse; off the mat it says the mat is needed. What a real hand does
// over the picture is for a phone (hand-mode.md, Task 6).
import { expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { FAKE_CAMERA } from './browserArgs'
import { showStageControls, trackErrors } from './helpers'
import { startVirtual } from './lesson'

const video = fileURLToPath(new URL('./fixtures/mat.y4m', import.meta.url))

trackErrors()
test.use({
  baseURL: 'http://localhost:4175',
  permissions: ['camera'],
  launchOptions: { args: [...FAKE_CAMERA, `--use-file-for-fake-video-capture=${video}`] },
})
test.describe.configure({ timeout: 180_000 })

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

test('on the mat, the hand is read from the overlay camera, coaches, and stops back to touch', async ({
  page,
}) => {
  const outside: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.hostname !== 'localhost') outside.push(u.hostname)
  })
  await startVirtual(page)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  await chooseMode(page, 'Hand')
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await expect(page.getByText(/On the printed mat/)).toBeVisible({ timeout: 30_000 })
  // No front-camera panel: the overlay's camera is the only one.
  await expect(page.getByTestId('hand-panel')).toHaveCount(0)
  const panel = page.getByTestId('hand-camera')
  const ready = panel.getByText(/Reach into the picture/)
  const tooSlow = page.getByText(/Hand mode is too slow on this phone/)
  await expect(ready.or(tooSlow)).toBeVisible({ timeout: 120_000 })
  expect(outside).toEqual([])
  if (await ready.isVisible()) {
    // The mask is in the page but draws nothing without a hand.
    await expect(page.getByTestId('hand-mask')).toHaveCount(1)
    await panel.getByRole('button', { name: 'Stop Hand mode' }).click()
  }
  await expect(panel).toHaveCount(0)
  await showStageControls(page)
  await page.getByRole('button', { name: 'Bench tools' }).click()
  await expect(
    page
      .getByRole('dialog', { name: 'Bench tools' })
      .getByRole('button', { name: 'Touch & mouse', pressed: true }),
  ).toBeVisible()
})

test('off the mat, Hand mode says the mat is needed and touch keeps working', async ({ page }) => {
  await startVirtual(page)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  await chooseMode(page, 'Hand')
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await expect(page.getByText(/On the printed mat/)).toBeVisible({ timeout: 30_000 })
  await showStageControls(page)
  await page.getByRole('button', { name: /Place by hand/ }).click()
  await expect(page.getByTestId('hand-needs-mat')).toBeVisible()
  await expect(page.getByTestId('hand-camera')).toHaveCount(0)
  await expect(page.getByTestId('hand-panel')).toHaveCount(0)
})
