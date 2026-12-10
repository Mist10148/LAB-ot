// P8-261: lift Cup A, hold it over Cup B and tip it to decant, like a bottle (2D bench).
import { expect, test, type Page } from '@playwright/test'
import { open } from './helpers'

async function ack(page: Page) {
  const main = page.locator('main')
  for (const name of [/I understand/, /confirm done/, /is watching/]) {
    const b = main.getByRole('button', { name })
    for (let i = await b.count(); i > 0; i--) await b.first().click()
  }
}

/** Paper Mode (on by default since P8-331) asks first at this step; a build with it off goes
 *  straight to the bench (B-224). */
async function onScreenBench(page: Page) {
  await expect(page.getByText(/Step 2 of/)).toBeVisible()
  const choice = page.getByRole('radio', { name: /Use the on-screen bench/ })
  await choice.or(page.locator('[data-bench-view]')).first().waitFor()
  if (await choice.isVisible()) await choice.click()
  // On a phone the bench opens below the choice: bring it into view before dragging.
  const cup = page.getByTestId('cup-cupA')
  if (await cup.count()) await cup.scrollIntoViewIfNeeded()
}

test('lifting Cup A, putting it down, then tipping it over Cup B decants it', async ({ page }) => {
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
  await onScreenBench(page)
  const centre = async (id: string) => {
    const box = (await page.getByTestId(id).boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const a = await centre('cup-cupA')
  const b = await centre('cup-cupB')
  // Lift Cup A: the real cup leaves its place and follows the pointer, with the tilt gauge.
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x + 40, a.y - 30, { steps: 6 })
  await expect(page.getByTestId('bottle-decant')).toBeVisible()
  await expect(page.getByTestId('cup-cupA')).toHaveCSS('opacity', '0')
  // Put it down: nothing is poured and the cup is back.
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.getByTestId('bottle-decant')).toHaveCount(0)
  await expect(page.getByTestId('cup-cupA')).toHaveCSS('opacity', '1')
  await expect(page.locator('main').getByText(/Cup B: .*\d+ mL/)).toHaveCount(0)
  // Carry it over Cup B, hold still, pull down to tip it, and it pours.
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y - 40, { steps: 10 })
  await page.waitForTimeout(450)
  await page.mouse.move(b.x, b.y + 60, { steps: 6 })
  await page.waitForTimeout(1200)
  await page.mouse.up()
  await expect(
    page
      .locator('main')
      .getByText(/Cup B: .*\d+ mL/)
      .first(),
  ).toBeVisible()
})

test('3D: tipping Cup A over Cup B decants it, Escape puts it down (P8-261)', async ({ page }) => {
  test.setTimeout(240_000)
  await page.addInitScript(() => {
    const raw = localStorage.getItem('sinag-settings')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
    saved.state = { ...saved.state, demoList: true, benchView: '3d' }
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
  await onScreenBench(page)
  await expect(page.locator('[data-testid="bench-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  await page.waitForFunction(() => !!(window as unknown as { __bench3d?: unknown }).__bench3d)
  const at = (id: string) =>
    page.evaluate(
      (i) =>
        (
          window as unknown as {
            __bench3d: { screen: (id: string, l: number) => { x: number; y: number } | null }
          }
        ).__bench3d.screen(i, 0),
      id,
    )
  const a = (await at('cupA'))!
  const b = (await at('cupB'))!
  // Lift, then Escape: nothing pours.
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x + 30, a.y - 30, { steps: 4 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('main').getByText(/Cup B: .*\d+ mL/)).toHaveCount(0)
  // Carry over Cup B, hold, pull down to tip, and it pours.
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y - 30, { steps: 4 })
  await page.waitForTimeout(450)
  await page.mouse.move(b.x, b.y + 70, { steps: 4 })
  await page.waitForTimeout(1500)
  await page.mouse.up()
  await expect(
    page
      .locator('main')
      .getByText(/Cup B: .*\d+ mL/)
      .first(),
  ).toBeVisible()
})
