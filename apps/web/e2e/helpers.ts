// Shared helpers for the end-to-end journeys.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { expect, test, type Page } from '@playwright/test'

const require = createRequire(import.meta.url)
const AXE = require.resolve('axe-core/axe.min.js')

const errors = new WeakMap<Page, string[]>()

/** Fail the test on page errors and console errors. */
export function trackErrors() {
  test.beforeEach(async ({ page }) => {
    const list: string[] = []
    errors.set(page, list)
    page.on('pageerror', (e) => list.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' && !/serviceworker|favicon|net::ERR/i.test(m.text()))
        list.push(m.text())
    })
  })

  test.afterEach(async ({ page }) => {
    expect(errors.get(page) ?? []).toEqual([])
  })
}

/** Go to a page, accepting the first-launch privacy notice the way a student would. */
export async function open(page: Page, path: string) {
  await page.goto(path)
  // The notice appears once settings have loaded, so wait briefly for it.
  const accept = page.getByRole('button', { name: "OK, let's start" })
  const shown = await accept
    .waitFor({ state: 'visible', timeout: 3000 })
    .then(() => true)
    .catch(() => false)
  // The sheet animates in; click again if the first click landed mid-animation.
  if (shown)
    await expect(async () => {
      if (await accept.isVisible()) await accept.click({ timeout: 2000 })
      await expect(accept).toBeHidden({ timeout: 1000 })
    }).toPass({ timeout: 10_000 })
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
