// P8-227: with a class server and nobody signed in (state B), the Teacher page leads with the
// teacher sign-in; this device's own sessions sit below it in "On this device", and the page
// never names the server.
import { expect, test } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()

const SUPABASE = 'https://e2e-mock.supabase.co'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': '*',
}

test.describe('Teacher page with the fake Supabase project', () => {
  test.use({ baseURL: 'http://localhost:4174' })

  test('state B: sign-in first, this phone below it', async ({ page }) => {
    // Nobody signs in here: every auth call is refused, every table is empty.
    await page.context().route(`${SUPABASE}/**`, (route) => {
      const req = route.request()
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
      const auth = new URL(req.url()).pathname.startsWith('/auth/')
      return route.fulfill({
        status: auth ? 401 : 200,
        headers: { ...CORS, 'Content-Type': 'application/json' },
        body: auth ? JSON.stringify({ error: 'not_signed_in' }) : '[]',
      })
    })
    await open(page, '/teacher')
    const signIn = page.getByText('Teacher sign-in')
    const phone = page.locator('[data-on-this-phone]')
    await expect(signIn).toBeVisible()
    await expect(phone).toBeVisible()
    const [a, b] = [await signIn.boundingBox(), await phone.boundingBox()]
    expect(a!.y).toBeLessThan(b!.y)
    // Open the section, load the demo groups, and they appear under it.
    await phone.locator('summary').click()
    await phone.getByRole('button', { name: 'Load demo data' }).click()
    await expect(phone.getByRole('button', { name: "Export this phone's CSV" })).toBeEnabled()
    await expect(page.locator('main')).not.toContainText(/supabase/i)
  })
})
