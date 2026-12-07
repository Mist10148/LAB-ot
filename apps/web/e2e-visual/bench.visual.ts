// The bench must not quietly look worse (P8-40): gallery snapshots in 2D and 3D, Low and
// High, light and dark; and the Low preset holds about 30 fps or better with the CPU
// slowed 4× (a mid-range Android phone), High reported against its 60 fps target.
import { appendFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

/**
 * The hard "Low ≥ 30 fps" check runs locally only (Job C): GitHub runners vary in speed,
 * so CI reports the figure without failing. BENCH_FPS_GATE=1 or 0 overrides.
 */
/** CPU slow-down for the frame-rate checks (4 = a mid-range Android phone). */
const CPU_RATE = Number(process.env.CPU_RATE ?? 4)

const FPS_GATE = process.env.BENCH_FPS_GATE ? process.env.BENCH_FPS_GATE === '1' : !process.env.CI

/** Print a frame rate and add it to the GitHub job summary when there is one. */
function reportFps(line: string) {
  console.log(line)
  const summary = process.env.GITHUB_STEP_SUMMARY
  if (summary) appendFileSync(summary, `- ${line}\n`)
}

async function settings(page: Page, s: Record<string, unknown>) {
  await page.addInitScript((v) => {
    const saved = JSON.parse(localStorage.getItem('sinag-settings') || '{"state":{},"version":2}')
    Object.assign(saved.state, { privacyAccepted: true }, v)
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  }, s)
}

// High = High-poly, medium = Mid-poly, low = Low-poly (P8-60), in both benches.
const COMBOS = [
  ['high', 'light'],
  ['medium', 'light'],
  ['low', 'light'],
  ['high', 'dark'],
] as const

for (const [preset, theme] of COMBOS)
  test(`gallery: ${preset}, ${theme}`, async ({ page }) => {
    await settings(page, {})
    await page.goto(`/dev/bench-gallery?view=both&preset=${preset}&theme=${theme}&still=1`)
    await page.getByTestId('bench-gallery').waitFor()
    await page.addStyleTag({ content: '.sticky { position: static !important; }' })
    await page.waitForTimeout(5000) // lazy 3D chunk, environment and shadows
    // Tipped vessels with liquid (§12 of the physics plan): Low and High, two cameras.
    const tipped = preset === 'medium' ? [] : ['tipped', 'tipped-low']
    for (const id of ['items', 'levels', 'colours', 'effects', 'motion', ...tipped]) {
      const section = page.locator(`[data-section="${id}"]`)
      await section.scrollIntoViewIfNeeded()
      await page.waitForTimeout(600)
      await expect(section).toHaveScreenshot(`gallery-${id}-${preset}-${theme}.png`)
    }
  })

/** Walk the balloon lesson to the step that tips the baking soda in, in virtual mode. */
async function toBalloonReaction(page: Page) {
  await page.goto('/lessons/baking-soda-balloon')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  const main = page.locator('main')
  for (let guard = 0; guard < 12; guard++) {
    // The step's controls render after the lazy 3D bench.
    await page
      .getByRole('button', { name: /^(Check my step|Next|Finish)/ })
      .first()
      .waitFor()
    await page.waitForTimeout(1200)
    if (
      await main
        .getByRole('radio', { name: /Balloon/ })
        .isVisible()
        .catch(() => false)
    )
      return
    for (const name of [/I understand/, /confirm done/]) {
      const b = page.getByRole('button', { name })
      for (let i = await b.count(); i > 0; i--) await b.first().click()
    }
    for (const t of await main
      .locator('button[aria-pressed="false"]:not([data-bench-view] *)')
      .elementHandles())
      if (await t.isVisible()) await t.click()
    for (const box of await main.locator('textarea').all()) await box.fill('It makes gas.')
    const submit = main.getByRole('button', { name: 'Submit answers' })
    if (await submit.isVisible()) await submit.click()
    // Each step's bench action (P5-15): spoon the soda into the balloon, pour the vinegar.
    for (const name of ['Spoon into Balloon', 'Pour into Bottle']) {
      const act = main.getByRole('button', { name })
      if (await act.isVisible().catch(() => false)) await act.click()
    }
    // A check the camera can't make (no bleach) is confirmed by the group.
    const confirm = page.locator('button[aria-pressed="false"]', { hasText: 'We checked' })
    if (await confirm.isVisible().catch(() => false)) await confirm.click()
    const check = page.getByRole('button', { name: 'Check my step' })
    if (await check.isVisible()) await check.click()
    await page.getByRole('button', { name: /^(Next|Finish)/ }).click()
    await page.waitForTimeout(250)
  }
  throw new Error('never reached the balloon step')
}

/** Frames per second while the reaction (fizz, bubbles, balloon) animates, CPU slowed 4×. */
async function reactionFps(page: Page, preset: 'low' | 'high') {
  await settings(page, {
    benchView: '3d',
    graphics: {
      preset,
      sharpness: 1.5,
      antialias: preset !== 'low',
      realisticGlass: preset === 'high',
      labels3d: true,
      animations: true,
    },
  })
  await page.setViewportSize({ width: 412, height: 915 })
  await toBalloonReaction(page)
  await page.getByTestId('bench-3d').scrollIntoViewIfNeeded()
  await page.waitForTimeout(2500)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_RATE })
  await page
    .locator('main')
    .getByRole('radio', { name: /Balloon/ })
    .click()
  // Since P5-15 the balloon is put on the bottle (its soda falls in), not poured.
  await page.locator('main').getByRole('button', { name: 'Put the balloon on Bottle' }).click()
  // The reaction renders every frame for about 6 s: count the scene's own renders over
  // 3 s of it (not rAF callbacks, which run whether or not anything is drawn).
  await page.waitForTimeout(600)
  const frames = () =>
    page.evaluate(() =>
      (window as unknown as { __bench3d: { frames: () => number } }).__bench3d.frames(),
    )
  const before = await frames()
  await page.waitForTimeout(3000)
  const fps = ((await frames()) - before) / 3
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  return fps
}

test('Low holds 30 fps or better with the CPU slowed 4×', async ({ page }, info) => {
  const fps = await reactionFps(page, 'low')
  info.annotations.push({ type: 'fps', description: `Low: ${fps.toFixed(1)} fps` })
  reportFps(`Low preset, CPU ×${CPU_RATE}: ${fps.toFixed(1)} fps (local gate at ×4: ≥ 30)`)
  // CI only reports (runner speed varies); locally Low must hold 30 fps.
  if (FPS_GATE) expect(fps).toBeGreaterThanOrEqual(30)
})

test('Auto picks Low-poly and Quirky on a slowed CPU, and holds 30 fps (P8-60)', async ({
  page,
}, info) => {
  test.setTimeout(150_000)
  await settings(page, {
    benchView: '3d',
    deviceCheck: null,
    graphics: {
      preset: 'auto',
      sharpness: 1.5,
      antialias: true,
      realisticGlass: true,
      labels3d: true,
      animations: true,
      modelDetail: 'auto',
      physics: 'auto',
    },
  })
  await page.setViewportSize({ width: 412, height: 915 })
  // A slow phone from the start: the device check runs on the slowed CPU.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_RATE })
  await toBalloonReaction(page)
  const bench = page.locator('[data-bench-detail]')
  // The check times High-poly, then Mid-poly, and settles on Low-poly with Quirky physics.
  await expect(bench).toHaveAttribute('data-bench-detail', 'low', { timeout: 60_000 })
  await expect(bench).toHaveAttribute('data-bench-physics', 'simple')
  // No physics engine was downloaded for it.
  const engines = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((n) => /rapier|planck/.test(n)),
  )
  expect(engines).toEqual([])
  await page
    .locator('main')
    .getByRole('radio', { name: /Balloon/ })
    .click()
  await page.locator('main').getByRole('button', { name: 'Put the balloon on Bottle' }).click()
  await page.waitForTimeout(600)
  const frames = () =>
    page.evaluate(() =>
      (window as unknown as { __bench3d: { frames: () => number } }).__bench3d.frames(),
    )
  const before = await frames()
  await page.waitForTimeout(3000)
  const fps = ((await frames()) - before) / 3
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  info.annotations.push({ type: 'fps', description: `Auto: ${fps.toFixed(1)} fps` })
  reportFps(`Auto (Low-poly, Quirky), CPU ×${CPU_RATE}: ${fps.toFixed(1)} fps (local gate: ≥ 30)`)
  if (FPS_GATE) expect(fps).toBeGreaterThanOrEqual(30)
})

test('High is reported against its 60 fps target', async ({ page }, info) => {
  const fps = await reactionFps(page, 'high')
  info.annotations.push({ type: 'fps', description: `High: ${fps.toFixed(1)} fps` })
  reportFps(`High preset, CPU ×${CPU_RATE}: ${fps.toFixed(1)} fps (target 60 on a modern phone)`)
  if (FPS_GATE) expect(fps).toBeGreaterThan(0)
})
