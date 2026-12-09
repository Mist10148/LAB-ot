// P8-242: carry Cup A over Cup B to decant it, the same pour a tap runs (2D bench).
import { expect, test, type Page } from '@playwright/test'
import { open } from './helpers'

async function ack(page: Page) {
  const main = page.locator('main')
  for (const name of [/I understand/, /confirm done/, /is watching/]) {
    const b = main.getByRole('button', { name })
    for (let i = await b.count(); i > 0; i--) await b.first().click()
  }
}

test('dragging Cup A over Cup B decants it, and letting go elsewhere does nothing', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    const raw = localStorage.getItem('sinag-settings')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
    saved.state = { ...saved.state, demoList: true, benchView: '2d' }
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  })
  await open(page, '/demo')
  await page
    .locator('[data-demo-lesson="separating-mixtures"]')
    .getByRole('button', { name: 'Start in Virtual' })
    .click()
  await expect(page.getByText('Step 1 of 4')).toBeVisible({ timeout: 60000 })
  for (const t of await page
    .locator('main')
    .locator('button[aria-pressed="false"]:not([data-bench-view] *)')
    .elementHandles())
    if (await t.isVisible()) await t.click()
  await ack(page)
  await page.getByRole('button', { name: /^Next/ }).click()
  await ack(page)
  await page.getByRole('radio', { name: /Use the on-screen bench/ }).click()
  const centre = async (id: string) => {
    const box = (await page.getByTestId(id).boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const a = await centre('cup-cupA')
  const b = await centre('cup-cupB')
  // Let go on empty tray: nothing is poured.
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x, a.y + 160, { steps: 6 })
  await expect(page.getByTestId('carry-ghost')).toBeVisible()
  await page.mouse.up()
  await expect(page.getByTestId('carry-ghost')).toHaveCount(0)
  await expect(page.locator('main').getByText(/Cup B: .*\d+ mL/)).toHaveCount(0)
  // Over Cup B: the ghost names it, and letting go pours.
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 10 })
  await expect(page.getByTestId('carry-ghost')).toContainText('→')
  await page.mouse.up()
  await expect(
    page
      .locator('main')
      .getByText(/Cup B: .*\d+ mL/)
      .first(),
  ).toBeVisible()
})
