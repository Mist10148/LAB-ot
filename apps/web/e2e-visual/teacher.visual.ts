// Teacher page states A and B (P8-227, docs/plans/teacher-page-cleanup.md) on a phone and a
// desktop, light and dark. A runs on a dev server with no class server (:5183); B on one with
// a fake project that this test answers itself (:5184), so nothing leaves the machine.
// Both start with no sessions, so the pictures do not depend on the date or demo data.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  ['phone', { width: 375, height: 812 }],
  ['desktop', { width: 1440, height: 900 }],
] as const
const STATES = [
  ['A', 'http://localhost:5183'],
  ['B', 'http://localhost:5184'],
] as const
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': '*',
}

async function prepare(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((v) => {
    const saved = JSON.parse(localStorage.getItem('sinag-settings') || '{"state":{},"version":2}')
    Object.assign(saved.state, { privacyAccepted: true, theme: v })
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  }, theme)
  await page.route('https://e2e-mock.supabase.co/**', (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const auth = new URL(req.url()).pathname.startsWith('/auth/')
    return route.fulfill({
      status: auth ? 401 : 200,
      headers: { ...CORS, 'Content-Type': 'application/json' },
      body: auth ? '{"error":"not_signed_in"}' : '[]',
    })
  })
}

for (const [state, origin] of STATES)
  for (const [size, viewport] of SIZES)
    for (const theme of ['light', 'dark'] as const)
      test(`teacher ${state}: ${size}, ${theme}`, async ({ page }) => {
        await page.setViewportSize(viewport)
        await prepare(page, theme)
        await page.goto(`${origin}/teacher`)
        await expect(page.getByRole('heading', { name: 'Teacher dashboard' })).toBeVisible()
        if (state === 'A')
          await expect(page.getByText(/Sessions saved on this phone/)).toBeVisible()
        else await expect(page.getByText('Teacher sign-in')).toBeVisible()
        await page.waitForTimeout(500)
        await expect(page).toHaveScreenshot(`teacher-${state}-${size}-${theme}.png`, {
          fullPage: true,
          animations: 'disabled',
        })
      })
