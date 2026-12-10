// The full-screen camera stage (P8-283–288) in the flag build (port 4175). The flag is on
// by default since P8-331, so the default build's camera tests (ar.e2e.ts, bench3d.e2e.ts
// "camera overlay: …") meet the stage too.
import { expect, test } from '@playwright/test'
import { FAKE_CAMERA } from './browserArgs'
import { open, trackErrors } from './helpers'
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
  // The bench's controls sit in a sheet over the picture. Step 2 has a safety reminder
  // waiting, so it opens itself; it hides and shows.
  const sheet = page.getByTestId('stage-sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Bench tools' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Hide controls' }).click()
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

test('a blocked camera says why over the bench, with no mat hint, and Turn off leaves', async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('blocked', 'NotAllowedError'))
  })
  await startVirtual(page)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  const card = page.getByTestId('bench-camera-off')
  await expect(card).toBeVisible()
  await expect(card.getByRole('alert')).toContainText('The camera is blocked')
  await expect(card.getByRole('button', { name: 'Try again' })).toBeVisible()
  // Nothing about the printed mat while there is no picture to find it in.
  await expect(page.getByTestId('mat-status')).toHaveCount(0)
  await card.getByRole('button', { name: 'Turn off camera overlay' }).click()
  await expect(page.getByTestId('camera-stage')).toHaveCount(0)
})

test('2D in the stage leaves for the 2D bench and keeps focus on the view switch', async ({
  page,
}) => {
  await startVirtual(page)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  const sheet = page.getByTestId('stage-sheet')
  await sheet.getByRole('button', { name: 'Show controls' }).click()
  await sheet.getByRole('button', { name: '2D', exact: true }).click()
  await expect(page.getByTestId('camera-stage')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '2D', exact: true })).toBeFocused()
  await expect(page.getByRole('button', { name: '2D', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test("the step's safety reminders and Check's answer are in the stage, not behind it", async ({
  page,
}) => {
  await startVirtual(page)
  await goToStep(page, 2)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  const stage = page.getByTestId('camera-stage')
  await expect(stage).toBeVisible()
  // A safety reminder waits to be accepted: the sheet opens itself and shows it.
  const tasks = stage.getByTestId('stage-tasks')
  const ack = tasks.getByRole('button', { name: 'I understand' }).first()
  await expect(ack).toBeVisible()
  await expect(
    stage.getByTestId('stage-sheet').getByRole('button', { name: 'Hide controls' }),
  ).toBeVisible()
  // Check before accepting: its answer shows in the stage too.
  await page.getByRole('button', { name: 'Check my step' }).click()
  await expect(tasks.getByText(/safety reminder/)).toBeVisible()
  for (let i = await tasks.getByRole('button', { name: 'I understand' }).count(); i > 0; i--)
    await tasks.getByRole('button', { name: 'I understand' }).first().click()
  // Leaving puts them back on the page.
  await page.getByRole('button', { name: 'Exit camera' }).click()
  await expect(page.getByTestId('stage-tasks')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Check my step' })).toBeVisible()
})

test('the Finder scan opens the camera full screen with its controls on top', async ({ page }) => {
  await open(page, '/finder')
  await page.getByRole('button', { name: 'Scan table' }).click()
  const stage = page.getByTestId('camera-stage')
  await expect(stage).toBeVisible()
  // Scan's own controls and what was found float on the picture.
  await expect(stage.getByRole('button', { name: 'Stop scanning' })).toBeVisible()
  await expect(stage.getByTestId('stage-found')).toBeVisible()
  // No bench here: Exit only, without Sound and Labels.
  await expect(stage.getByRole('button', { name: /Labels/ })).toHaveCount(0)
  // "See experiments" goes back to the list, with the scan still running.
  await stage.getByRole('button', { name: /See experiments/ }).click()
  await expect(stage).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Stop scanning' })).toBeVisible()
  await page.getByRole('button', { name: 'Stop scanning' }).click()
  // Esc leaves too.
  await page.getByRole('button', { name: 'Scan table' }).click()
  await expect(page.getByTestId('camera-stage')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('camera-stage')).toHaveCount(0)
})
