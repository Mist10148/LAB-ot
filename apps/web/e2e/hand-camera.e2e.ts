// Hand mode over the camera overlay (P8-295 to P8-299) in the flag build (port 4175, Hand
// and the full-screen camera on). The fake camera plays the printed mat, so the tray
// anchors; it shows no hand, so this checks the wiring end to end: the hand model reads
// the overlay's video (no front-camera panel), coaches, loads only from this site, and
// stops back to Touch & mouse; off the mat it says the mat is needed. The source movement
// test sends synthetic hand intents over a straight-down camera image.
import { expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { FAKE_CAMERA } from './browserArgs'
import { showStageControls, trackErrors } from './helpers'
import { goToStep, startVirtual } from './lesson'

const video = fileURLToPath(new URL('./fixtures/mat-overhead.y4m', import.meta.url))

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

test('an overhead camera hand grab moves a real 3D source', async ({ page }) => {
  await startVirtual(page)
  await goToStep(page, 2)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await expect(page.getByText(/On the printed mat/)).toBeVisible({ timeout: 30_000 })
  const result = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="bench-3d"] canvas')!
    const rect = canvas.getBoundingClientRect()
    const debug = (
      window as unknown as { __bench3d: { held: () => { x: number; z: number } | null } }
    ).__bench3d
    let found: { x: number; y: number; source: string | null } | null = null
    for (let y = rect.top + 10; y < rect.bottom && !found; y += 10) {
      for (let x = rect.left + 10; x < rect.right; x += 10) {
        const detail = { x, y, source: null as string | null }
        canvas.dispatchEvent(new CustomEvent('sinag:hand-pick', { detail }))
        if (detail.source) {
          found = detail
          break
        }
      }
    }
    if (!found) return null
    const send = (detail: unknown[]) =>
      canvas.dispatchEvent(new CustomEvent('sinag:hand-scene', { detail }))
    send([{ type: 'carry', sourceId: found.source, at: { x: found.x, z: found.y } }])
    const before = debug.held()
    send([{ type: 'move', at: { x: found.x + 100, z: found.y - 100 } }])
    const after = debug.held()
    send([{ type: 'cancel' }])
    return { before, after }
  })
  expect(result?.before).not.toBeNull()
  expect(result?.after).not.toBeNull()
  expect(result?.after).not.toEqual(result?.before)
})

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
