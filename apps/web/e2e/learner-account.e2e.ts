// Optional learner accounts (docs/plans/student-accounts.md §6, P8-111).
// - With no backend (the production build here), there is no Account section at all.
// - Against the fake Supabase project (second preview build), a learner creates an account
//   in place of the phone's anonymous user, then signs in on a fresh browser profile and
//   gets their lesson back. Every Supabase request is answered here; nothing leaves the
//   machine.
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()

const SUPABASE = 'https://e2e-mock.supabase.co'
const UID = '00000000-0000-4000-8000-0000000000e7'
const EMAIL = 'bituin@example.com'
const LESSON_SESSION = '30000000-0000-4000-8000-0000000000e7'
const HOLDER = '30000000-0000-4000-8000-0000000000e8'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'Content-Range',
}
const JSON_HEADERS = { ...CORS, 'Content-Type': 'application/json' }

/** A JWT-shaped token (not signed: tests only). */
function token(claims: Record<string, unknown>) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    sub: UID,
    role: 'authenticated',
    aud: 'authenticated',
    iat: now,
    exp: now + 3600,
    ...claims,
  })}.e2e`
}

const user = (anonymous: boolean) => ({
  id: UID,
  aud: 'authenticated',
  role: 'authenticated',
  email: anonymous ? undefined : EMAIL,
  is_anonymous: anonymous,
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString(),
})

const session = (anonymous: boolean, learner: boolean) => ({
  access_token: token(
    learner
      ? { is_anonymous: false, user_role: 'learner' }
      : { is_anonymous: anonymous, user_role: 'group' },
  ),
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: 'e2e-refresh',
  user: user(anonymous),
})

/** The fake project: one learner, upgraded in place, with one lesson and one game saved. */
async function mockSupabase(context: BrowserContext) {
  const state = { learner: false, upgraded: false, uploads: 0 }
  await context.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(req.url())
    const reply = (body: unknown, status = 200) =>
      route.fulfill({ status, headers: JSON_HEADERS, body: JSON.stringify(body) })
    switch (url.pathname) {
      case '/auth/v1/signup': // anonymous sign-in
        return reply(session(true, false))
      case '/auth/v1/user':
        if (req.method() === 'PUT') state.upgraded = true
        return reply(user(!state.upgraded))
      case '/auth/v1/token':
        if (url.searchParams.get('grant_type') === 'password') {
          const body = JSON.parse(req.postData() ?? '{}') as { email?: string }
          if (body.email !== EMAIL) return reply({ error: 'invalid_grant' }, 400)
          state.learner = true
        }
        return reply(session(!state.upgraded && !state.learner, state.learner))
      case '/rest/v1/learners':
        state.learner = true
        return route.fulfill({ status: 201, headers: CORS, body: '' })
      case '/rest/v1/sessions':
        if (req.method() !== 'GET') {
          state.uploads++
          return route.fulfill({ status: 201, headers: CORS, body: '' })
        }
        return reply([
          {
            id: LESSON_SESSION,
            lesson_id: 'red-cabbage-ph',
            mode: 'virtual',
            group_name: 'Bituin',
            class_code: null,
            class_id: null,
            assignment_id: null,
            status: 'completed',
            current_step_id: null,
            flag: null,
            started_at: '2026-12-01T01:00:00Z',
            updated_at: '2026-12-01T02:00:00Z',
            completed_at: '2026-12-01T02:00:00Z',
            score: null,
            score_source: 'server',
          },
          {
            id: HOLDER,
            lesson_id: 'loose:game:dye',
            mode: 'virtual',
            group_name: 'Bituin',
            class_code: null,
            class_id: null,
            assignment_id: null,
            status: 'in_progress',
            current_step_id: null,
            flag: null,
            started_at: '2026-12-01T03:00:00Z',
            updated_at: '2026-12-01T03:00:00Z',
            completed_at: null,
            score: null,
          },
        ])
      case '/rest/v1/events':
        if (req.method() !== 'GET') {
          state.uploads++
          return route.fulfill({ status: 201, headers: CORS, body: '' })
        }
        return reply([
          {
            id: '40000000-0000-4000-8000-0000000000e7',
            session_id: LESSON_SESSION,
            type: 'session_completed',
            step_id: null,
            payload: {},
            client_ts: '2026-12-01T02:00:00Z',
          },
          {
            id: '40000000-0000-4000-8000-0000000000e8',
            session_id: HOLDER,
            type: 'minigame_played',
            step_id: null,
            payload: { game: 'dye', correct: 3, total: 3, group: 'Bituin' },
            client_ts: '2026-12-01T03:00:00Z',
          },
        ])
      default:
        return route.fulfill({ status: 404, headers: CORS, body: '{}' })
    }
  })
  return state
}

/** What this browser profile keeps in IndexedDB (the app's own Dexie database). */
function localRows(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ sessions: string[]; events: string[] }>((resolve, reject) => {
        const req = indexedDB.open('sinag-lab')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const tx = req.result.transaction(['sessions', 'events'])
          const s = tx.objectStore('sessions').getAll()
          const e = tx.objectStore('events').getAll()
          tx.oncomplete = () =>
            resolve({
              sessions: (s.result as { id: string }[]).map((x) => x.id),
              events: (e.result as { sessionId: string }[]).map((x) => x.sessionId),
            })
        }
      }),
  )
}

test('with no backend there is no Account section', async ({ page }) => {
  await open(page, '/settings')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.locator('#account')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toHaveCount(0)
})

test.describe('with the fake Supabase project', () => {
  test.use({ baseURL: 'http://localhost:4174' })

  test('a learner creates an account in place, then gets the lesson back on a fresh profile', async ({
    browser,
  }) => {
    test.setTimeout(90_000)
    // Phone 1: create the account (the anonymous user is upgraded in place).
    const first = await browser.newContext({ baseURL: 'http://localhost:4174' })
    const state = await mockSupabase(first)
    const page = await first.newPage()
    await open(page, '/settings?account=signup#account')
    const account = page.locator('#account')
    await expect(account.getByText(/under 18/)).toBeVisible()
    await account.getByLabel('Email').fill(EMAIL)
    await account.getByLabel(/^Password/).fill('correct horse battery')
    await account.getByLabel(/Display name/).fill('Bituin')
    await account.getByRole('button', { name: 'Create my account' }).click()
    await expect(page.getByTestId('account-signed-in')).toBeVisible({ timeout: 20_000 })
    await expect(account.getByText(`Signed in as ${EMAIL}`)).toBeVisible()
    expect(state.learner).toBe(true)
    await first.close()

    // Phone 2: a fresh browser profile with nothing on it.
    const second = await browser.newContext({ baseURL: 'http://localhost:4174' })
    await mockSupabase(second)
    const fresh = await second.newPage()
    await open(fresh, '/settings?account=signin#account')
    expect((await localRows(fresh)).sessions).toEqual([])
    const signIn = fresh.locator('#account')
    await signIn.getByLabel('Email').fill(EMAIL)
    await signIn.getByLabel(/^Password/).fill('correct horse battery')
    await signIn.getByRole('button', { name: 'Sign in and get my progress back' }).click()
    await expect(signIn.getByText(/Welcome back! 1 lessons came back/)).toBeVisible({
      timeout: 20_000,
    })
    const rows = await localRows(fresh)
    // The lesson came back; the game's holder session became its local id again.
    expect(rows.sessions).toEqual([LESSON_SESSION])
    expect(rows.events.sort()).toEqual(['game:dye', LESSON_SESSION].sort())
    await second.close()
  })
})
