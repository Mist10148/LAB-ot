// The three tray choices (P8-173, Task 2): Auto, Virtual tray and No tray, on the 2D and
// the 3D bench with no camera. Auto and Virtual tray look the same without a camera (the
// tray); No tray draws a plain table top. Over a camera No tray draws nothing under the
// items, which needs a camera and is checked in tray e2e instead.
import { expect, test } from '@playwright/test'
import { toBenchStep } from './player'

for (const tray of ['auto', 'virtual', 'none'] as const)
  for (const view of ['2d', '3d'] as const)
    test(`tray ${tray}, ${view}`, async ({ page }) => {
      await page.setViewportSize({ width: 1138, height: 712 })
      await toBenchStep(page, {
        benchTray: tray,
        benchView: view,
        // Low detail and no animation keep the software-rendered 3D pixels steady.
        graphics: { preset: 'low', animations: false, modelDetail: 'low', physics: 'quirky' },
      })
      const bench = page.getByTestId(view === '2d' ? 'bench-2d' : 'bench-3d')
      await expect(bench).toBeVisible()
      await page.waitForTimeout(view === '3d' ? 5000 : 800)
      await expect(bench).toHaveScreenshot(`tray-${tray}-${view}.png`)
    })
