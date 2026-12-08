// The lesson player at three sizes (P8-168, docs/plans/bench-ux-research.md §2): phone
// portrait, phone landscape and a tablet on its side, on the 2D bench so the pixels do not
// depend on WebGL. New in P8-168; update with --update-snapshots after an intended change.
import { expect, test } from '@playwright/test'
import { toBenchStep } from './player'

const SIZES = [
  ['phone-portrait', { width: 412, height: 915 }],
  ['phone-landscape', { width: 915, height: 412 }],
  ['tablet', { width: 1138, height: 712 }],
] as const

for (const [name, size] of SIZES)
  test(`player layout: ${name}`, async ({ page }) => {
    await page.setViewportSize(size)
    await toBenchStep(page)
    await expect(page.getByTestId('bench-2d')).toBeVisible()
    await page.waitForTimeout(800)
    await expect(page).toHaveScreenshot(`layout-${name}.png`)
  })
