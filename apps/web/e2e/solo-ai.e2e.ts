// Solo mode (docs/AI-LAB-GUIDE.md §9): a device that never joined a class asks the live
// AI Lab Guide and gets an answer. Runs against the second preview build, which knows a
// fake Supabase project; every Supabase request is answered here (mock provider), so
// nothing leaves the machine.
import { expect, test, type Page, type Route } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()
test.use({ baseURL: 'http://localhost:4174' })

const SUPABASE = 'https://e2e-mock.supabase.co'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

/** A JWT-shaped token for an anonymous device with no class (not signed: tests only). */
function anonToken() {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    sub: '00000000-0000-4000-8000-00000000501a',
    role: 'authenticated',
    aud: 'authenticated',
    is_anonymous: true,
    iat: now,
    exp: now + 3600,
  })}.e2e`
}

interface Calls {
  signups: number
  asks: { auth: string | null; body: Record<string, unknown> }[]
}

/** Answers the fake project's auth and AI endpoints; `ai` decides the AI reply. */
async function mockSupabase(page: Page, ai: (route: Route) => Promise<void>): Promise<Calls> {
  const calls: Calls = { signups: 0, asks: [] }
  await page.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(req.url())
    if (url.pathname === '/auth/v1/signup') {
      calls.signups++
      const token = anonToken()
      return route.fulfill({
        status: 200,
        headers: { ...CORS, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: token,
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          refresh_token: 'e2e-refresh',
          user: {
            id: '00000000-0000-4000-8000-00000000501a',
            aud: 'authenticated',
            role: 'authenticated',
            is_anonymous: true,
            app_metadata: {},
            user_metadata: {},
            created_at: new Date().toISOString(),
          },
        }),
      })
    }
    if (url.pathname === '/functions/v1/ai-teacher') {
      calls.asks.push({
        auth: req.headers()['authorization'] ?? null,
        body: JSON.parse(req.postData() ?? '{}') as Record<string, unknown>,
      })
      return ai(route)
    }
    return route.fulfill({ status: 404, headers: CORS, body: '{}' })
  })
  return calls
}

async function openGuide(page: Page) {
  await open(page, '/lessons/red-cabbage-ph')
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/\/play\//)
  await page.getByRole('button', { name: 'Ask LAB-ot' }).click()
}

async function ask(page: Page, question: string) {
  await page.getByRole('textbox', { name: 'Type your question…' }).fill(question)
  await page.getByRole('button', { name: 'Send' }).click()
}

test('an unjoined device asks the live guide and gets an answer (solo mode)', async ({ page }) => {
  const calls = await mockSupabase(page, (route) =>
    route.fulfill({
      status: 200,
      headers: { ...CORS, 'Content-Type': 'text/event-stream' },
      body:
        'data: {"text":"What colour do you see in cup A "}\n\n' +
        'data: {"text":"after the calamansi?"}\n\ndata: [DONE]\n\n',
    }),
  )
  await openGuide(page)
  // Signing in waits for the first question (B-32): nothing yet.
  expect(calls.signups).toBe(0)
  await ask(page, 'Why is cup A not pink?')
  await expect(
    page.getByText('What colour do you see in cup A after the calamansi?').first(),
  ).toBeVisible()
  expect(calls.signups).toBe(1)
  expect(calls.asks).toHaveLength(1)
  expect(calls.asks[0].auth).toMatch(/^Bearer /)
  expect(calls.asks[0].body).toMatchObject({ question: 'Why is cup A not pink?', language: 'en' })
})

test('at the solo limit the guide says so kindly and shows a prepared hint', async ({ page }) => {
  await mockSupabase(page, (route) =>
    route.fulfill({
      status: 429,
      headers: { ...CORS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'solo_limit', scope: 'day' }),
    }),
  )
  await openGuide(page)
  await ask(page, 'What should we do next?')
  await expect(
    page.getByText("You've asked a lot today. Here's a prepared hint.").first(),
  ).toBeVisible()
  // A limit is not a passing failure: no Try again.
  await expect(page.getByRole('button', { name: /Try again/ })).toHaveCount(0)
})
