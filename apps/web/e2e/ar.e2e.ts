import { expect, test } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
})

test('camera overlay starts a live stream and stops it when closed', async ({ page }) => {
  await open(page, '/lessons/red-cabbage-ph')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await expect
    .poll(() =>
      page.evaluate(() => {
        const video = document.querySelector('video')
        return !!video?.srcObject && video.readyState >= 2
      }),
    )
    .toBe(true)
  await expect(page.getByText(/does not track the desk/)).toBeVisible()
  await page.evaluate(() => {
    const stream = document.querySelector('video')?.srcObject as MediaStream
    ;(window as Window & { testStream?: MediaStream }).testStream = stream
  })
  await page.getByRole('button', { name: 'Turn off camera overlay' }).click()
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
  await open(page, '/lessons/red-cabbage-ph')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await page.getByRole('button', { name: 'Place on desk (AR)' }).click({ timeout: 20_000 })
  await expect(page.getByRole('alert').first()).toContainText('Surface-tracked AR is unavailable')
  await expect
    .poll(() =>
      page.evaluate(() => {
        const video = document.querySelector('video')
        return !!video?.srcObject && video.readyState >= 2
      }),
    )
    .toBe(true)
})

test('camera overlay stays active across steps and pours into one cup at a time', async ({
  page,
}) => {
  await open(page, '/lessons/red-cabbage-ph')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await page.getByRole('button', { name: 'Show 3D over camera' }).click()
  await expect(page.getByText(/does not track the desk/)).toBeVisible()
  await expect(page.getByText(/Pouring becomes available/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pour into Cup A' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Check my step' }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Add the indicator' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Turn off camera overlay' })).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => !!document.querySelector('video')?.srcObject))
    .toBe(true)
  await page.getByRole('button', { name: 'Pour into Cup A' }).click()
  await expect(page.getByText('Cup A: purple', { exact: true })).toBeVisible()
  await expect(page.getByText(/Cup B: purple/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Pour into Cup B' }).click()
  await expect(page.getByText(/Cup A: purple · Cup B: purple/)).toBeVisible()
  const canvas = page.locator('canvas')
  const bounds = await canvas.boundingBox()
  if (!bounds) throw new Error('3D view is not visible')
  await canvas.click({ position: { x: bounds.width / 2, y: bounds.height * 0.52 } })
  await expect(page.getByText(/Cup C: purple/)).toBeVisible()
})
