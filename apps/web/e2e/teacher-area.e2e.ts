// The Teacher area (P8-318 to P8-325) in the accounts flag build (port 4176: the fake
// Supabase project, VITE_FEATURE_TEACHER_AREA and VITE_FEATURE_WELCOME on). Today's Teacher
// page and its tests (teacher.e2e.ts) stay as they are in the other builds.
import { expect, test, type Page } from '@playwright/test'
import { CLASS_ID, mockSupabase, session } from './fakeAccounts'
import { open, trackErrors } from './helpers'

trackErrors()
test.use({ baseURL: 'http://localhost:4176' })

const CLASS = {
  id: CLASS_ID,
  teacher_id: '00000000-0000-4000-8000-0000000000f1',
  name: '7-Rizal',
  grade_level: 7,
  join_code: 'K7P2QX',
  join_open: true,
  ai_enabled: true,
  default_hint_level: 'balanced',
  created_at: '2026-12-01T00:00:00Z',
}

async function signedInTeacher(page: Page) {
  const state = await mockSupabase(page, 'teacher', { classes: [CLASS] })
  await page.addInitScript((s) => {
    localStorage.setItem('sb-e2e-mock-auth-token', JSON.stringify(s))
  }, session('teacher'))
  return state
}

test('signed out: the landing, and the demo dashboard with made-up groups only', async ({
  page,
}) => {
  await mockSupabase(page)
  await open(page, '/teacher')
  const landing = page.getByTestId('teacher-landing')
  await expect(landing.getByRole('heading', { name: 'LAB-ot for teachers' })).toBeVisible()
  await expect(landing.getByRole('listitem')).toHaveCount(6)
  await expect(page.getByRole('navigation', { name: 'Teacher area' })).toHaveCount(0)
  await landing.getByRole('link', { name: 'Try the demo dashboard' }).click()
  await expect(page).toHaveURL(/\/teacher\/demo$/)
  await page.getByRole('button', { name: 'Load the demo class' }).click()
  // The demo's groups fill the dashboard; nothing is sent (the fake project would answer).
  await expect(
    page
      .getByTestId('teacher-demo')
      .getByText(/Grupo|Group/)
      .first(),
  ).toBeVisible()
})

test('Sign in as teacher goes through the welcome page and comes back to the area', async ({
  page,
}) => {
  await mockSupabase(page, null, { classes: [CLASS] })
  await open(page, '/teacher')
  await page.getByRole('link', { name: 'Sign in as teacher' }).click()
  await expect(page).toHaveURL(/\/welcome\?role=teacher&next=%2Fteacher|next=\/teacher/)
  await page.getByLabel('School email').fill('teacher@example.com')
  await page.getByLabel(/^Password/).fill('a-good-password')
  await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/teacher\/overview$/)
  await expect(page.getByTestId('teacher-overview')).toBeVisible()
})

test('a signed-in teacher reaches every page of the area from its nav', async ({ page }) => {
  await signedInTeacher(page)
  await open(page, '/teacher')
  await expect(page).toHaveURL(/\/teacher\/overview$/)
  const nav = page.getByRole('navigation', { name: 'Teacher area' })
  const pages: [string, string][] = [
    ['Classes', 'teacher-classes'],
    ['Assignments', 'teacher-assignments'],
    ['Results', 'teacher-results'],
    ['Builder', 'teacher-builder'],
    ['Print', 'teacher-print'],
    ['Class settings', 'teacher-settings'],
    ['On this phone', 'teacher-this-phone'],
    ['Overview', 'teacher-overview'],
  ]
  for (const [name, id] of pages) {
    await nav.getByRole('link', { name, exact: true }).click()
    await expect(page.getByTestId(id)).toBeVisible()
  }
  await nav.getByRole('link', { name: 'Classes', exact: true }).click()
  await expect(page.getByText('K7P2QX')).toBeVisible()
  await nav.getByRole('link', { name: 'Class settings', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: /AI for this class/ })).toBeChecked()
})

test('class settings save the AI switch for the class', async ({ page }) => {
  await signedInTeacher(page)
  const sent: unknown[] = []
  page.on('request', (r) => {
    if (r.url().includes('/rest/v1/classes') && r.method() === 'PATCH') sent.push(r.postDataJSON())
  })
  await open(page, '/teacher/settings')
  await page.getByRole('checkbox', { name: /AI for this class/ }).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(sent).toContainEqual({ ai_enabled: false })
})

test('a learner account sees that the area is for teachers', async ({ page }) => {
  await mockSupabase(page, 'learner')
  await page.addInitScript((s) => {
    localStorage.setItem('sb-e2e-mock-auth-token', JSON.stringify(s))
  }, session('learner'))
  await open(page, '/teacher')
  await expect(page.getByTestId('teacher-area-note')).toContainText(/learner account/)
})
