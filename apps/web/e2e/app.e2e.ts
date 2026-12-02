// Main journeys at every viewport (P8-06): navigation, a virtual lesson, Challenge Mode,
// the teacher demo dashboard, no horizontal scroll, no console errors, colour contrast.
import { createRequire } from 'node:module'
import { expect, test, type Page } from '@playwright/test'

const require = createRequire(import.meta.url)
const AXE = require.resolve('axe-core/axe.min.js')

const errors = new WeakMap<Page, string[]>()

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

/** Go to a page, accepting the first-launch privacy notice the way a student would. */
async function open(page: Page, path: string) {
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

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
}

async function contrast(page: Page) {
  await page.addScriptTag({ path: AXE })
  const violations = await page.evaluate(async () => {
    const r = await (window as unknown as { axe: typeof import('axe-core') }).axe.run(document, {
      runOnly: ['color-contrast'],
    })
    return r.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')))
  })
  expect(violations).toEqual([])
}

test('first launch shows the privacy notice once', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('dialog', { name: 'Before we start' })).toBeVisible()
  await page.getByRole('button', { name: "OK, let's start" }).click()
  await page.reload()
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('home, missions and badges', async ({ page }, info) => {
  await open(page, '/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await noHorizontalScroll(page)
  await contrast(page)
  await page.screenshot({ path: info.outputPath('home.png'), fullPage: true })

  await open(page, '/missions')
  await expect(page.getByRole('heading', { name: 'Missions', level: 1 })).toBeVisible()
  await noHorizontalScroll(page)

  await open(page, '/badges')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await noHorizontalScroll(page)
})

test('virtual lesson: start and check the first step', async ({ page }, info) => {
  await open(page, '/lessons/red-cabbage-ph')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
  await expect(page.getByRole('heading', { name: 'Set up five cups' })).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 })
  await noHorizontalScroll(page)
  await page.screenshot({ path: info.outputPath('player.png') })
})

test('bug hunt opens from the mission path', async ({ page }) => {
  await open(page, '/challenge/red-cabbage-ph/messy-table')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await noHorizontalScroll(page)
})

test('teacher demo dashboard', async ({ page }, info) => {
  await open(page, '/teacher')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await noHorizontalScroll(page)
  await page.screenshot({ path: info.outputPath('teacher.png'), fullPage: true })
})

test('lessons, settings and kit guide fit the screen', async ({ page }) => {
  for (const path of ['/lessons', '/settings', '/lessons/red-cabbage-ph/kit', '/print', '/join']) {
    await open(page, path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await noHorizontalScroll(page)
  }
})
