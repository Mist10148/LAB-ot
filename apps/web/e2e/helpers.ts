// Shared helpers for the end-to-end journeys.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { expect, test, type Page } from '@playwright/test'

const require = createRequire(import.meta.url)
const AXE = require.resolve('axe-core/axe.min.js')

const errors = new WeakMap<Page, string[]>()

/**
 * Fail the test on page errors and console errors. `allow` names console errors a spec
 * expects (the browser's own log of a refused request, say).
 */
export function trackErrors(allow?: RegExp) {
  test.beforeEach(async ({ page }) => {
    const list: string[] = []
    errors.set(page, list)
    page.on('pageerror', (e) => list.push(e.message))
    page.on('console', (m) => {
      // A 429 is the browser's own log of an answered limit (solo-ai.e2e.ts), not a bug.
      // MediaPipe (Hand mode) prints its own "INFO: …" lines through console.error.
      if (
        m.type() === 'error' &&
        !/serviceworker|favicon|net::ERR|status of 429|^INFO: /i.test(m.text()) &&
        !allow?.test(m.text())
      )
        list.push(m.text())
    })
  })

  test.afterEach(async ({ page }) => {
    expect(errors.get(page) ?? []).toEqual([])
  })
}

/**
 * Opens a page as a returning user: the first-launch privacy notice is accepted in local
 * storage before the app loads, so it can never appear late and block a click (it did,
 * at random, when many WebGL tests ran at once). The notice itself is tested on its own
 * (app.e2e.ts), which navigates without this helper.
 */
export async function open(
  page: Page,
  path: string,
  opts: { bench3d?: boolean; adultAsked?: boolean } = {},
) {
  await page.addInitScript(
    ({ bench3d, adultAsked }) => {
      const raw = localStorage.getItem('sinag-settings')
      const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
      let changed = false
      if (!saved.state?.privacyAccepted) {
        saved.state = { ...saved.state, privacyAccepted: true }
        changed = true
      }
      // A test that needs the 3D bench asks for it: Auto picks 2D on a machine it takes for
      // a low-end phone (a 2-core CI runner, B-123). Set once, so a test can still switch.
      if (bench3d && saved.state.benchView === undefined) {
        saved.state.benchView = '3d'
        changed = true
      }
      if (changed) localStorage.setItem('sinag-settings', JSON.stringify(saved))
      // A student alone is asked once per S2 lesson whether an adult is there (solo mode):
      // answered "yes" up front, like the privacy notice; adult.e2e.ts tests the question.
      if (!adultAsked && !localStorage.getItem('sinag-adult-check'))
        localStorage.setItem(
          'sinag-adult-check',
          JSON.stringify({ 'red-cabbage-ph': 'yes', 'starch-iodine-test': 'yes' }),
        )
    },
    { bench3d: !!opts.bench3d, adultAsked: !!opts.adultAsked },
  )
  await page.goto(path)
}

export async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
}

export async function contrast(page: Page) {
  // Evaluate the source directly: the page's CSP (as in production) blocks injected
  // script tags, but not code run through the DevTools protocol.
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(readFileSync(AXE, 'utf8'))
  const violations = await page.evaluate(async () => {
    const r = await (window as unknown as { axe: typeof import('axe-core') }).axe.run(document, {
      runOnly: ['color-contrast'],
    })
    return r.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')))
  })
  expect(violations).toEqual([])
}

/**
 * Pass the preparation check of a Full Kit or Improvised lesson (P5-10, P5-12) by ticking
 * every item on the checklist, as a group that has everything would.
 */
export async function completePrep(page: Page) {
  const start = page.getByRole('button', { name: 'Begin experiment' })
  await expect(start).toBeVisible()
  for (const box of await page.locator('main input[type="checkbox"]:visible').all())
    if (!(await box.isChecked())) await box.check()
  await start.click()
}

/**
 * The camera stage keeps the bench's controls in a sheet that starts closed (board F8):
 * open it when it is there. A no-op where there is no stage.
 */
export async function showStageControls(page: Page) {
  const show = page.getByTestId('stage-sheet').getByRole('button', { name: 'Show controls' })
  await show.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {})
  if (await show.isVisible()) await show.click()
}
