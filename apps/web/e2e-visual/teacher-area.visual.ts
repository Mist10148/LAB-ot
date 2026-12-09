// The Teacher area (P8-318 to P8-325) with its flag on, on a phone and a desktop: the
// signed-out landing and each page a signed-in teacher sees. The dev server on :5186 points
// at a fake project that this test answers itself (e2e/fakeAccounts.ts), so nothing leaves
// the machine. Today's Teacher page keeps its own pictures (teacher.visual.ts).
import { expect, test, type Page } from '@playwright/test'
import { CLASS_ID, UID, mockSupabase, session } from '../e2e/fakeAccounts'

const ORIGIN = 'http://localhost:5186'
const SIZES = [
  ['phone', { width: 375, height: 812 }],
  ['desktop', { width: 1440, height: 900 }],
] as const
const CLASS = {
  id: CLASS_ID,
  teacher_id: UID,
  name: '7-Rizal',
  grade_level: 7,
  join_code: 'K7P2QX',
  join_open: true,
  ai_enabled: true,
  default_hint_level: 'balanced',
  created_at: '2026-12-01T00:00:00Z',
}
const PAGES = [
  ['overview', '/teacher/overview', 'teacher-overview'],
  ['classes', '/teacher/classes', 'teacher-classes'],
  ['assignments', '/teacher/assignments', 'teacher-assignments'],
  ['results', '/teacher/results', 'teacher-results'],
  ['settings', '/teacher/settings', 'teacher-settings'],
] as const

async function prepare(page: Page, signedIn: boolean) {
  await page.addInitScript(
    ({ s }) => {
      const saved = JSON.parse(localStorage.getItem('sinag-settings') || '{"state":{},"version":2}')
      Object.assign(saved.state, { privacyAccepted: true, theme: 'light' })
      localStorage.setItem('sinag-settings', JSON.stringify(saved))
      if (s) localStorage.setItem('sb-e2e-mock-auth-token', JSON.stringify(s))
    },
    { s: signedIn ? session('teacher') : null },
  )
  await mockSupabase(page, signedIn ? 'teacher' : null, { classes: [CLASS] })
}

async function shot(page: Page, name: string) {
  await page.evaluate(() => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    window.scrollTo(0, 0)
  })
  await page.waitForTimeout(400)
  await expect(page).toHaveScreenshot(name, { fullPage: true, animations: 'disabled' })
}

for (const [size, viewport] of SIZES) {
  test(`teacher area landing: ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await prepare(page, false)
    await page.goto(`${ORIGIN}/teacher`)
    await expect(page.getByTestId('teacher-landing')).toBeVisible()
    await shot(page, `teacher-area-landing-${size}.png`)
  })

  for (const [name, path, id] of PAGES)
    test(`teacher area ${name}: ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await prepare(page, true)
      await page.goto(`${ORIGIN}${path}`)
      await expect(page.getByTestId(id)).toBeVisible()
      // The class is loaded: its name (or, on Classes, its join code) is on the page.
      await expect(
        page.getByText(name === 'classes' ? 'K7P2QX' : '7-Rizal', { exact: false }).first(),
      ).toBeVisible()
      await shot(page, `teacher-area-${name}-${size}.png`)
    })
}
