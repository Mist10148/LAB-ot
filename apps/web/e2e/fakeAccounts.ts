// The fake Supabase project for the accounts flag build (port 4176): anonymous sign-in,
// joining a class, password sign-ins by email (learner@ or teacher@example.com), and canned
// table rows. Every request is answered here; nothing leaves the machine.
import type { Page } from '@playwright/test'

const SUPABASE = 'https://e2e-mock.supabase.co'
export const UID = '00000000-0000-4000-8000-0000000000f1'
export const CLASS_ID = '10000000-0000-4000-8000-0000000000f1'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'Content-Range',
}
const JSON_HEADERS = { ...CORS, 'Content-Type': 'application/json' }

export type Who = 'anon' | 'group' | 'learner' | 'teacher'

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
export async function mockSupabase(
  page: Page,
  start: Who | null = null,
  rows: Record<string, unknown[]> = {},
) {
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
    const table = url.pathname.replace('/rest/v1/', '')
    if (req.method() === 'GET' && rows[table]) return reply(rows[table])
    if (url.pathname.startsWith('/rest/v1/'))
      return req.method() === 'GET'
        ? reply([])
        : route.fulfill({ status: 201, headers: CORS, body: '' })
    return reply({})
  })
  return state
}
