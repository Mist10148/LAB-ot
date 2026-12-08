// The lesson player's layout (P8-164 to P8-168, docs/plans/bench-ux-research.md): every
// control at least 44 × 44 CSS px, no sideways scroll, the step and the bench together on
// a phone, two columns on a phone on its side, and the Bench tools sheet.
import { expect, test, type Page } from '@playwright/test'
import { contrast, noHorizontalScroll, open, trackErrors } from './helpers'
import { goToStep } from './lesson'

trackErrors()

async function startOn2D(page: Page) {
  await open(page, '/lessons/red-cabbage-ph')
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('sinag-settings') || '{"state":{},"version":2}')
    saved.state.benchView = '2d'
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  })
  await page.reload()
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
  await goToStep(page, 2)
  await expect(page.getByTestId('bench-2d')).toBeVisible()
}

/** Visible controls smaller than 44 × 44 CSS px (WCAG 2.5.5, bench-ux-research D8). */
async function smallTargets(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    const items = document.querySelectorAll<HTMLElement>(
      'main button, main [role="radio"], main a[href], .fixed button',
    )
    for (const el of items) {
      const r = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      if (!r.width || !r.height || style.visibility === 'hidden') continue
      // Links inside a sentence are exempt (WCAG 2.5.8 "inline").
      if (el.tagName === 'A' && style.display === 'inline') continue
      // Elements inside the 2D drawing are not targets: BenchControls is (Bench2D.tsx).
      if (el.closest('svg')) continue
      if (r.width < 43.5 || r.height < 43.5)
        out.push(
          `${el.tagName} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(r.width)}×${Math.round(r.height)}`,
        )
    }
    return out
  })
}

test('controls are at least 44 px and nothing scrolls sideways', async ({ page }) => {
  test.setTimeout(60_000)
  await startOn2D(page)
  expect(await smallTargets(page)).toEqual([])
  await noHorizontalScroll(page)
  await contrast(page)
})

test('the Bench tools sheet holds the interaction modes', async ({ page }) => {
  test.setTimeout(60_000)
  await startOn2D(page)
  await page.getByRole('button', { name: 'Bench tools' }).click()
  const sheet = page.getByRole('dialog', { name: 'Bench tools' })
  await expect(sheet.getByRole('group', { name: 'How you work the bench' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
})

test('on a phone the step and the bench are on one screen', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout')
  test.setTimeout(60_000)
  await startOn2D(page)
  const step = await page.locator('main h1').first().boundingBox()
  const bench = await page.getByTestId('bench-2d').boundingBox()
  expect(step && bench).toBeTruthy()
  // The step comes first, the bench right after it, before the safety notes and materials.
  expect(bench!.y).toBeGreaterThan(step!.y)
  // The step's title and the top of the bench fit on one screen above the bottom bar.
  expect(bench!.y - step!.y).toBeLessThan(page.viewportSize()!.height - 160)
})

test('a phone on its side shows the bench beside the step', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout')
  test.setTimeout(60_000)
  const { width, height } = page.viewportSize()!
  await page.setViewportSize({ width: height, height: width })
  await startOn2D(page)
  const step = await page.locator('main h1').first().boundingBox()
  const bench = await page.getByTestId('bench-2d').boundingBox()
  expect(bench!.x + bench!.width).toBeLessThanOrEqual(step!.x + 1)
  await noHorizontalScroll(page)
  expect(await smallTargets(page)).toEqual([])
})
