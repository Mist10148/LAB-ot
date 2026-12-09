// One welcome and sign-in page (P8-312 to P8-317) in the accounts flag build (port 4176:
// the fake Supabase project, VITE_FEATURE_WELCOME on). Every Supabase request is answered
// here, so nothing leaves the machine. The default builds keep the first-run card.
import { expect, test, type Page } from '@playwright/test'
import { trackErrors } from './helpers'

// The fake project refuses a wrong password with a 400, which the browser logs.
trackErrors(/status of 400/)
test.use({ baseURL: 'http://localhost:4176' })

const SUPABASE = 'https://e2e-mock.supabase.co'
const UID = '00000000-0000-4000-8000-0000000000f1'
const CLASS_ID = '10000000-0000-4000-8000-0000000000f1'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'Content-Range',
}
const JSON_HEADERS = { ...CORS, 'Content-Type': 'application/json' }

type Who = 'anon' | 'group' | 'learner' | 'teacher'

function token(who: Who) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const claims =
    who === 'anon'
      ? { is_anonymous: true, user_role: 'group' }
      : who === 'group'
        ? { is_anonymous: true, user_role: 'group', class_id: CLASS_ID }
        : { is_anonymous: false, user_role: who }
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    sub: UID,
    role: 'authenticated',
    aud: 'authenticated',
    iat: now,
    exp: now + 3600,
    ...claims,
  })}.e2e`
}

const user = (who: Who) => ({
  id: UID,
  aud: 'authenticated',
  role: 'authenticated',
  email: who === 'learner' || who === 'teacher' ? `${who}@example.com` : undefined,
  is_anonymous: who === 'anon' || who === 'group',
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString(),
})

export const session = (who: Who) => ({
  access_token: token(who),
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: `e2e-${who}`,
  user: user(who),
})

/** The fake project: anonymous sign-in, joining a class, and password sign-ins by email. */
export async function mockSupabase(page: Page, start: Who | null = null) {
  const state: { who: Who | null } = { who: start }
  await page.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(req.url())
    const reply = (body: unknown, status = 200) =>
      route.fulfill({ status, headers: JSON_HEADERS, body: JSON.stringify(body) })
    if (url.pathname === '/auth/v1/signup') {
      state.who = 'anon'
      return reply(session('anon'))
    }
    if (url.pathname === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'password') {
        const { email } = JSON.parse(req.postData() ?? '{}') as { email?: string }
        if (email === 'teacher@example.com') state.who = 'teacher'
        else if (email === 'learner@example.com') state.who = 'learner'
        else
          return reply(
            { error: 'invalid_grant', error_description: 'Invalid login credentials' },
            400,
          )
      }
      return reply(session(state.who ?? 'anon'))
    }
    if (url.pathname === '/auth/v1/user') return reply(user(state.who ?? 'anon'))
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: CORS })
    if (url.pathname === '/rest/v1/rpc/join_class') {
      state.who = 'group'
      return reply(CLASS_ID)
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return reply(null)
    if (url.pathname.startsWith('/rest/v1/'))
      return req.method() === 'GET'
        ? reply([])
        : route.fulfill({ status: 201, headers: CORS, body: '' })
    return reply({})
  })
  return state
}

const welcome = (page: Page) => page.getByTestId('welcome')
const settingsOf = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('sinag-settings') ?? '{}').state as Record<string, unknown>,
  )

test('a first start shows the welcome page; Continue skips it for good, and the app works offline', async ({
  page,
  context,
}) => {
  await mockSupabase(page)
  await page.goto('/lessons')
  await expect(welcome(page)).toBeVisible()
  await expect(page).toHaveURL(/\/welcome\?next=%2Flessons/)
  await expect(welcome(page).getByRole('group', { name: 'Language' })).toBeVisible()
  await page.getByRole('button', { name: /Continue without an account/ }).click()
  await expect(page).toHaveURL(/\/lessons$/)
  expect(await settingsOf(page)).toMatchObject({ welcome: 'skipped', privacyAccepted: true })
  // Never again.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await expect(welcome(page)).toHaveCount(0)
  // And nothing needs the network: the service worker is off in tests, so move around in
  // the loaded app instead of reloading.
  await context.setOffline(true)
  await page.getByRole('link', { name: 'Home' }).first().click()
  await page.getByRole('link', { name: 'Lessons' }).first().click()
  await expect(page).toHaveURL(/\/lessons$/)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await expect(welcome(page)).toHaveCount(0)
  await context.setOffline(false)
})

test('a student signs in on the welcome page and goes on to where they were going', async ({
  page,
}) => {
  await mockSupabase(page)
  await page.goto('/welcome?role=student&mode=in&next=/badges')
  const form = page.getByTestId('welcome-student')
  await form.getByLabel('Email').fill('learner@example.com')
  await form.getByLabel(/^Password/).fill('a-good-password')
  await form.getByRole('button', { name: 'Sign in and get my progress back' }).click()
  await expect(page).toHaveURL(/\/badges$/)
  expect(await settingsOf(page)).toMatchObject({ welcome: 'done' })
})

test('a wrong password says so in plain words, and Forgot password is there', async ({ page }) => {
  await mockSupabase(page)
  await page.goto('/signin')
  await expect(page).toHaveURL(/role=student/)
  const form = page.getByTestId('welcome-student')
  await form.getByLabel('Email').fill('nobody@example.com')
  await form.getByLabel(/^Password/).fill('a-wrong-password')
  await form.getByRole('button', { name: 'Sign in and get my progress back' }).click()
  await expect(form.getByText(/don't match/)).toBeVisible()
  await form.getByRole('button', { name: 'Forgot password?' }).click()
  await expect(form.getByRole('button', { name: 'Send the link' })).toBeVisible()
})

test('a class group joins with the code and goes on', async ({ page }) => {
  await mockSupabase(page)
  await page.goto('/welcome')
  await welcome(page)
    .getByRole('button', { name: /Class group/ })
    .click()
  await page.getByPlaceholder('K7P2QX').fill('K7P2QX')
  await page.getByPlaceholder('Grupo 3').fill('Grupo 3')
  await page.getByRole('button', { name: 'Join class' }).click()
  await expect(page).toHaveURL(/localhost:4176\/$/)
  expect(await settingsOf(page)).toMatchObject({
    welcome: 'done',
    classCode: 'K7P2QX',
    groupName: 'Grupo 3',
  })
})

test('a teacher signs in and lands on the Teacher page', async ({ page }) => {
  await mockSupabase(page)
  await page.goto('/welcome?role=teacher')
  await expect(page.getByText(/This is for teachers/)).toBeVisible()
  await page.getByLabel('School email').fill('teacher@example.com')
  await page.getByLabel(/^Password/).fill('a-good-password')
  await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/teacher/)
})

test('someone already signed in never sees the welcome page', async ({ page }) => {
  await mockSupabase(page, 'learner')
  await page.addInitScript((s) => {
    localStorage.setItem('sb-e2e-mock-auth-token', JSON.stringify(s))
  }, session('learner'))
  const seen: string[] = []
  page.on('framenavigated', (f) => {
    if (f === page.mainFrame()) seen.push(f.url())
  })
  await page.goto('/badges')
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await page.waitForTimeout(1000)
  await expect(page).toHaveURL(/\/badges$/)
  await expect(welcome(page)).toHaveCount(0)
  expect(seen.some((u) => u.includes('/welcome'))).toBe(false)
})
