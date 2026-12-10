import { expect, test } from '@playwright/test'
import { open, showStageControls, trackErrors } from './helpers'
import { FAKE_CAMERA } from './browserArgs'

trackErrors()
// Software WebGL on parallel workers is slow: give every 3D test room.
test.describe.configure({ timeout: 90_000 })
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [...FAKE_CAMERA],
  },
})

// The fake camera can take a while to start on a busy 2-core CI runner: the polls below
// wait up to 20 s (B-134).
test('camera overlay starts a live stream and stops it when closed', async ({ page }) => {
  await open(page, '/lessons/red-cabbage-ph', { bench3d: true })
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await showStageControls(page)
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const video = document.querySelector('video')
          return !!video?.srcObject && video.readyState >= 2
        }),
      { timeout: 20_000 },
    )
    .toBe(true)
  await expect(page.getByText(/does not track the desk/)).toBeVisible()
  await page.evaluate(() => {
    const stream = document.querySelector('video')?.srcObject as MediaStream
    ;(window as Window & { testStream?: MediaStream }).testStream = stream
  })
  await page.getByRole('button', { name: 'Exit camera' }).click()
  await expect(page.locator('video')).toHaveCount(0)
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as Window & { testStream?: MediaStream }).testStream
          ?.getTracks()
          .every((track) => track.readyState === 'ended'),
      ),
    )
    .toBe(true)
})

test('falls back to a live camera overlay when tracked AR is unavailable', async ({ page }) => {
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
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const video = document.querySelector('video')
          return !!video?.srcObject && video.readyState >= 2
        }),
      { timeout: 20_000 },
    )
    .toBe(true)
})

test('camera overlay stays active across steps and pours into one cup at a time', async ({
  page,
}) => {
  await open(page, '/lessons/red-cabbage-ph', { bench3d: true })
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await showStageControls(page)
  await expect(page.getByText(/does not track the desk/)).toBeVisible()
  await expect(page.getByText(/Pouring becomes available/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pour into Cup A' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Check my step' }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Add the indicator' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Exit camera' })).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => !!document.querySelector('video')?.srcObject), {
      timeout: 20_000,
    })
    .toBe(true)
  await page.getByRole('button', { name: 'Pour into Cup A' }).click()
  await expect(page.getByText(/^Cup A: purple, \d+ mL$/)).toBeVisible()
  await expect(page.getByText(/Cup B: purple/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Pour into Cup B' }).click()
  await expect(page.getByText(/Cup A: purple, \d+ mL · Cup B: purple/)).toBeVisible()
  // Tap cup C in the scene (the bench reports where its items are on screen).
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.waitForFunction(() => !!(window as unknown as { __bench3d?: unknown }).__bench3d)
  // The full-screen camera (on by default since P8-331) puts the controls in a sheet over the
  // bottom of the picture; a phone hides them to reach the cups under it.
  const hide = page.getByRole('button', { name: 'Hide controls' })
  if (await hide.isVisible()) await hide.click()
  const c = await page.evaluate(() =>
    (
      window as unknown as {
        __bench3d: { screen: (id: string, lift: number) => { x: number; y: number } | null }
      }
    ).__bench3d.screen('cupC', -20),
  )
  if (!c) throw new Error('cup C is not on screen')
  await page.mouse.click(c.x, c.y)
  // What each cup holds is in the controls: show them again.
  const show = page.getByRole('button', { name: 'Show controls' })
  if (await show.isVisible()) await show.click()
  await expect(page.getByText(/Cup C: purple/)).toBeVisible()
})
