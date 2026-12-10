// P8-215: every lesson's two-minute demo path, in every mode it supports, from the hidden
// Demo list to the demo summary. The full lessons are tested elsewhere and stay the default.
import { expect, test, type Page } from '@playwright/test'
import { open, trackErrors } from './helpers'
import { stepNumber } from './lesson'

trackErrors()

type Mode = 'virtual' | 'improvised' | 'full_kit'
const MODE_NAME: Record<Mode, string> = {
  virtual: 'Virtual',
  improvised: 'Improvised',
  full_kit: 'Full Kit',
}

/** What to pour on each Virtual demo step (step number → [source to choose, target buttons]). */
type Pours = Record<number, [RegExp | null, RegExp][]>
const PATHS: { lesson: string; modes: Mode[]; pours?: Pours; steps: number }[] = [
  {
    lesson: 'red-cabbage-ph',
    modes: ['virtual'],
    steps: 4,
    pours: { 2: [[null, /^Pour into Cup B/]], 3: [[null, /^Pour into Cup D/]] },
  },
  {
    lesson: 'separating-mixtures',
    modes: ['virtual'],
    steps: 4,
    pours: {
      2: [[null, /^Pour into Cup B/]],
      3: [
        [/filtrate/i, /^Pour into Dish/],
        [null, /under the sun/],
      ],
    },
  },
  {
    lesson: 'starch-iodine-test',
    modes: ['virtual', 'improvised'],
    steps: 3,
    pours: { 2: [[null, /^Add drops to/]] },
  },
  {
    lesson: 'baking-soda-balloon',
    modes: ['virtual', 'improvised', 'full_kit'],
    steps: 4,
    pours: { 2: [[null, /^Pour into Bottle/]], 3: [[null, /^Put the balloon on/]] },
  },
  { lesson: 'refraction-water', modes: ['improvised', 'full_kit'], steps: 4 },
  { lesson: 'magnet-properties', modes: ['improvised', 'full_kit'], steps: 3 },
]

async function openDemoList(page: Page, extra: Record<string, unknown> = {}) {
  await page.addInitScript((more) => {
    const raw = localStorage.getItem('sinag-settings')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
    saved.state = { ...saved.state, demoList: true, ...more }
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  }, extra)
  await open(page, '/demo')
}

/** Answer and acknowledge everything a step shows, then pour what the demo pours. */
async function doStep(page: Page, pours: [RegExp | null, RegExp][] = []) {
  const main = page.locator('main')
  for (const name of [/I understand/, /confirm done/, /is watching/]) {
    const buttons = main.getByRole('button', { name })
    for (let i = await buttons.count(); i > 0; i--) await buttons.first().click()
  }
  for (const toggle of await main
    .locator('button[aria-pressed="false"]:not([data-bench-view] *)')
    .elementHandles())
    if (await toggle.isVisible()) await toggle.click()
  for (const box of await main.locator('textarea').all())
    await box.fill('Because the salt can dissolve in water and the sand cannot, as we saw.')
  const submit = main.getByRole('button', { name: 'Submit answers' })
  if (await submit.isVisible()) await submit.click()
  if (pours.length) {
    // Paper Mode (on by default since P8-331) asks first at a paper step: use the bench.
    const bench = main.getByRole('radio', { name: /Use the on-screen bench/ })
    await bench.or(main.locator('[data-bench-view]')).first().waitFor()
    if (await bench.isVisible()) await bench.click()
  }
  for (const [source, target] of pours) {
    if (source) await main.getByRole('radio', { name: source }).click()
    const buttons = main.getByRole('button', { name: target })
    await expect(buttons.first()).toBeVisible()
    for (const b of await buttons.all()) await b.click()
  }
}

/** What the bench says each vessel holds ("Cup B: pink", "A rice: blue-black"…). */
async function vesselStates(page: Page) {
  const text = await page.locator('main').innerText()
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^(Cup [A-E]|[A-E] [a-z]+|Bottle|Dish|Balloon)[^:]{0,20}: \S/.test(l))
    .sort()
}

/** Run one demo path to its summary; returns the vessel states after each step. */
async function runPath(page: Page, path: (typeof PATHS)[number], mode: Mode) {
  await page
    .locator(`[data-demo-lesson="${path.lesson}"]`)
    .getByRole('button', { name: `Start in ${MODE_NAME[mode]}` })
    .click()
  await expect(page).toHaveURL(/\/play\/demo-/)
  // No kit check: the demo starts on its first step.
  await expect(page.getByText(`Step 1 of ${path.steps}`)).toBeVisible()
  const states: string[][] = []
  for (let guard = 0; guard < 8; guard++) {
    const at = await stepNumber(page)
    await doStep(page, mode === 'virtual' ? path.pours?.[at] : [])
    const check = page.getByRole('button', { name: 'Check my step' })
    if (await check.isVisible()) await check.click()
    const next = page.getByRole('button', { name: /^(Next|Finish)/ })
    await expect(next, `demo step ${at} should pass`).toBeEnabled({ timeout: 15_000 })
    states.push(await vesselStates(page))
    const finishing = /Finish/.test((await next.textContent()) ?? '')
    await next.click()
    if (finishing) break
    await expect.poll(() => stepNumber(page)).not.toBe(at)
  }
  await expect(page).toHaveURL(/\/summary\/demo-/)
  await expect(page.getByRole('heading', { name: 'Demo done' })).toBeVisible()
  return states
}

test.describe('demo paths (P8-215)', () => {
  test('the Demo list is hidden until Settings turns it on', async ({ page }) => {
    await open(page, '/settings')
    await expect(page.getByRole('link', { name: 'Open the demo list' })).toHaveCount(0)
    await page.getByText('Show demo list').click()
    await page.getByRole('link', { name: 'Open the demo list' }).click()
    await expect(page.getByRole('heading', { name: 'Two-minute demos' })).toBeVisible()
  })

  for (const path of PATHS)
    for (const mode of path.modes)
      test(`${path.lesson} in ${MODE_NAME[mode]}`, async ({ page }) => {
        // The 3D bench is slow to build on the emulated tablet; match bench3d.e2e.ts.
        test.setTimeout(mode === 'virtual' ? 240_000 : 90_000)
        await openDemoList(page)
        await runPath(page, path, mode)
        // No score for a demo slice, and the way back to the list.
        await expect(page.getByText('Process score')).toHaveCount(0)
        await expect(page.getByRole('link', { name: 'Back to the demo list' })).toBeVisible()
      })
})

// P8-216: physics only moves things that are knocked; what a pour makes comes from the rules
// engine. Each Virtual demo path must end the same in Quirky (also what physics-off uses, the
// `simple` backend), in Realistic, and with the Buttons controls.
test.describe('Virtual demo paths give the same result whatever the physics (P8-216)', () => {
  for (const path of PATHS.filter((p) => p.modes.includes('virtual')))
    test(`${path.lesson}: Quirky, Realistic and Buttons agree`, async ({ page }, info) => {
      test.skip(info.project.name !== 'phone', 'one viewport is enough for a rules-level check')
      test.setTimeout(480_000)
      const runs: Record<string, string[][]> = {}
      for (const [name, extra] of [
        ['quirky', { physics: 'quirky' }],
        ['realistic', { physics: 'realistic' }],
        ['buttons', { physics: 'quirky', arInteraction: 'buttons' }],
      ] as const) {
        // Each run reloads the app; the last init script's settings win.
        await openDemoList(page, extra)
        runs[name] = await runPath(page, path, 'virtual')
      }
      expect(runs.quirky.flat().length, 'the bench names its vessels').toBeGreaterThan(0)
      expect(runs.realistic).toEqual(runs.quirky)
      expect(runs.buttons).toEqual(runs.quirky)
    })
})
