// Realistic physics in the browser (P8-53, P8-55, P8-60): a flick across the cups knocks
// them over in both benches, every tip reaches the rules engine (the summary and "Stand it
// up" buttons), and Stand it up sets a cup back. Runs on the visual suite's dev server,
// where VITE_FEATURE_PHYSICS is on. The 2D bench never loads Rapier or three.js.
import { expect, test, type Page } from '@playwright/test'

async function open(page: Page, view: '2d' | '3d', physics: 'realistic' | 'quirky') {
  // The dev server sends every module as its own request; the browser's default list of 250
  // would drop the late engine download, and the checks below read that list.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000))
  await page.addInitScript(
    ({ view, physics }) => {
      localStorage.setItem(
        'sinag-settings',
        JSON.stringify({
          state: {
            locale: 'en',
            privacyAccepted: true,
            benchView: view,
            arInteraction: 'touch',
            graphics: {
              preset: 'auto',
              sharpness: 1.5,
              antialias: true,
              realisticGlass: true,
              labels3d: true,
              animations: true,
              fitToMat: true,
              modelDetail: 'auto',
              physics,
            },
            deviceCheck: null,
          },
          version: 3,
        }),
      )
    },
    { view, physics },
  )
  await page.goto('/lessons/red-cabbage-ph')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  const adult = page.getByRole('button', { name: 'Yes, an adult is here' })
  if (await adult.isVisible().catch(() => false)) await adult.click()
  await page.getByRole('button', { name: 'Start' }).click()
  await page.getByRole('button', { name: 'Check my step' }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await expect(page.getByText(/Step 2 of/)).toBeVisible()
  const engine = view === '3d' ? 'rapier3d' : 'planck2d'
  await expect(page.locator('[data-bench-physics]')).toHaveAttribute(
    'data-bench-physics',
    physics === 'realistic' ? engine : 'simple',
    { timeout: 30_000 },
  )
}

/** Screen points: the source, and just past cups A and E on the drag plane. */
async function points(page: Page, view: '2d' | '3d') {
  if (view === '3d') {
    await page.locator('canvas').scrollIntoViewIfNeeded()
    await page.waitForFunction(() => (window as never as { __bench3d?: unknown }).__bench3d)
    return page.evaluate(() => {
      const b = (
        window as never as {
          __bench3d: { screen: (id: string, l: number) => { x: number; y: number } }
        }
      ).__bench3d
      return { from: b.screen('extract', 0), a: b.screen('cupA', 30), e: b.screen('cupE', 30) }
    })
  }
  await page.getByTestId('bench-2d').scrollIntoViewIfNeeded()
  const box = async (id: string) => (await page.getByTestId(id).boundingBox())!
  const [s, a, e] = await Promise.all([box('bottle-extract'), box('cup-cupA'), box('cup-cupE')])
  return {
    from: { x: s.x + s.width / 2, y: s.y + s.height / 2 },
    a: { x: a.x + a.width / 2, y: a.y + 10 },
    e: { x: e.x + e.width / 2, y: e.y + 10 },
  }
}

async function flick(page: Page, view: '2d' | '3d') {
  const { from, a, e } = await points(page, view)
  const dx = (e.x - a.x) / 4
  const dy = (e.y - a.y) / 4
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(a.x - dx, a.y - dy, { steps: 6 })
  await page.waitForTimeout(300)
  await page.mouse.move(e.x + dx, e.y + dy, { steps: 6 })
  await page.mouse.up()
}

for (const view of ['2d', '3d'] as const)
  test(`Realistic physics in ${view}: a flick knocks cups over, Stand it up sets one back`, async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await open(page, view, 'realistic')
    await flick(page, view)
    const stand = page.getByRole('button', { name: /^Stand Cup [A-E] up$/ })
    await expect(stand.first()).toBeVisible({ timeout: 10_000 })
    // Cups may still be falling: count once the number of tipped cups stops changing
    // (B-159), or a late fall looks like "Stand it up" did nothing.
    let count = -1
    await expect
      .poll(
        async () => {
          const now = await stand.count()
          const settled = now === count
          count = now
          return settled
        },
        { intervals: [750], timeout: 20_000 },
      )
      .toBe(true)
    await expect(page.getByText(/Cup [A-E]: tipped over/)).toBeVisible()
    await stand.first().click()
    await expect(stand).toHaveCount(count - 1)
    const loaded = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map((r) => r.name)
        .filter((n) => /rapier|planck|three/.test(n)),
    )
    if (view === '2d') expect(loaded.filter((n) => /rapier|three/.test(n))).toEqual([])
    else expect(loaded.some((n) => /rapier/.test(n))).toBe(true)
  })

test('Quirky chosen by hand never downloads a physics engine', async ({ page }) => {
  await open(page, '3d', 'quirky')
  await flick(page, '3d')
  await page.waitForTimeout(1000)
  const engines = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((r) => r.name)
      .filter((n) => /rapier|planck/.test(n)),
  )
  expect(engines).toEqual([])
})
