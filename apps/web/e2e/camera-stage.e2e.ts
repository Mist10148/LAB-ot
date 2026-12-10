// The full-screen camera stage (P8-283–288) in the flag build (port 4175). The flag is on
// by default since P8-331, so the default build's camera tests (ar.e2e.ts, bench3d.e2e.ts
// "camera overlay: …") meet the stage too.
import { expect, test } from '@playwright/test'
import { FAKE_CAMERA } from './browserArgs'
import { trackErrors } from './helpers'
import { goToStep, startVirtual } from './lesson'

trackErrors()
test.use({
  baseURL: 'http://localhost:4175',
  permissions: ['camera'],
  launchOptions: { args: [...FAKE_CAMERA] },
})
test.describe.configure({ timeout: 120_000 })

test('the camera overlay fills the screen, keeps Check and Next, and Esc goes back to the same step', async ({
  page,
}) => {
  await startVirtual(page)
  await goToStep(page, 2)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  const toggle = page.getByRole('button', { name: 'Show 3D over camera' })
  await toggle.click()

  const stage = page.getByTestId('camera-stage')
  await expect(stage).toBeVisible()
  await expect(page.getByRole('region', { name: 'Camera, full screen' })).toBeVisible()
  // Focus moves into the stage.
  await expect(page.getByRole('button', { name: 'Exit camera' })).toBeFocused()
  // The picture fills the whole screen, edge to edge, and the lesson's bar floats over it
  // (board F8).
  const view = page.viewportSize()!
  const s = (await stage.boundingBox())!
  const bench = (await page.getByTestId('bench-3d').boundingBox())!
  const bar = (await page.locator('[data-player-bar]').boundingBox())!
  expect(s.x).toBeLessThanOrEqual(1)
  expect(s.y).toBeLessThanOrEqual(1)
  expect(s.width).toBeGreaterThanOrEqual(view.width - 1)
  expect(s.height).toBeGreaterThanOrEqual(view.height - 1)
  expect(bench.height).toBeGreaterThan(view.height * 0.6)
  expect(bar.y + bar.height).toBeLessThanOrEqual(s.y + s.height + 1)
  // The stages and the step float at the top.
  await expect(page.getByRole('navigation', { name: /Lesson stages/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Prepare, you are here/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Do, not open yet/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  // The bench's controls start in a closed sheet over the picture, and show and hide.
  const sheet = page.getByTestId('stage-sheet')
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Show controls' }).click()
  await expect(sheet.getByRole('button', { name: 'Bench tools' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Hide controls' }).click()
  // Check my step and Ask stay reachable on top.
  await expect(page.getByRole('button', { name: 'Check my step' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Ask/ }).first()).toBeVisible()
  // Sound mutes for this camera session only.
  const sound = page.getByRole('button', { name: /Sound on/ })
  await sound.click()
  await expect(page.getByRole('button', { name: /Sound off/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.keyboard.press('Escape')
  await expect(stage).toHaveCount(0)
  await expect(page.getByText('Step 2 of')).toBeVisible()
  // The camera overlay is off again.
  await expect(toggle).toBeVisible()
})

test('Exit leaves the stage too', async ({ page }) => {
  await startVirtual(page)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await page.getByRole('button', { name: 'Exit camera' }).click()
  await expect(page.getByTestId('camera-stage')).toHaveCount(0)
  await expect(page.getByTestId('bench-3d')).toBeVisible()
})

test('labels name the parts and say what to do; Show labels Off hides them (P8-291–294)', async ({
  page,
}) => {
  await startVirtual(page)
  await goToStep(page, 2)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  const parts = page.getByRole('group', { name: 'Parts on the bench' })
  await expect(parts).toBeVisible()
  // Picking a cup from the Parts buttons shows its card over the 3D bench.
  await parts.getByRole('button', { name: 'Show Cup A' }).click()
  const card = page.locator('[data-testid="label-card"][data-label-id="cupA"]')
  await expect(card).toBeVisible()
  await expect(card).toContainText('Cup A')
  // Cards stay inside the bench.
  const bench = (await page.getByTestId('bench-3d').boundingBox())!
  const c = (await card.boundingBox())!
  expect(c.x).toBeGreaterThanOrEqual(bench.x - 1)
  expect(c.x + c.width).toBeLessThanOrEqual(bench.x + bench.width + 1)

  // Off hides the cards and the Parts buttons.
  await page.getByRole('button', { name: 'Bench tools' }).click()
  const sheet = page.getByRole('dialog', { name: 'Bench tools' })
  await sheet
    .getByRole('group', { name: 'Show labels' })
    .getByRole('button', { name: 'Off' })
    .click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('label-card')).toHaveCount(0)
  await expect(parts).toHaveCount(0)
})
