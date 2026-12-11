// One welcome and sign-in page (P8-312 to P8-317) in the accounts flag build (port 4176:
// the fake Supabase project, VITE_FEATURE_WELCOME on). Every Supabase request is answered
// here, so nothing leaves the machine. The default builds keep the first-run card.
import { expect, test, type Page } from '@playwright/test'
import { mockSupabase, session } from './fakeAccounts'
import { trackErrors } from './helpers'

// The fake project refuses a wrong password with a 400, which the browser logs.
trackErrors(/status of 400/)
test.use({ baseURL: 'http://localhost:4176' })

const welcome = (page: Page) => page.getByTestId('welcome')
const settingsOf = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('sinag-settings') ?? '{}').state as Record<string, unknown>,
  )

test('a first start shows the welcome page; Start skips it for good, and the app works offline', async ({
  page,
  context,
}) => {
  await mockSupabase(page)
  await page.goto('/lessons')
  await expect(welcome(page)).toBeVisible()
  await expect(page).toHaveURL(/\/welcome\?next=%2Flessons/)
  await expect(welcome(page).getByRole('group', { name: 'Language' })).toBeVisible()
  // No app navigation until a way in is chosen: every tab would lead back here.
  await expect(page.getByRole('link', { name: 'Lessons' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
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

// One screen: nothing to scroll on a small phone, a tablet or a laptop, and every way in shows.
for (const [width, height] of [
  [360, 740],
  [768, 1024],
  [1280, 800],
] as const) {
  test(`the welcome page fits one screen at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await mockSupabase(page)
    await page.goto('/welcome')
    await expect(welcome(page)).toBeVisible()
    for (const name of ['Start', 'Join my class', 'Student', 'Teacher'])
      await expect(welcome(page).getByRole('button', { name, exact: true })).toBeInViewport()
    const fits = await page.evaluate(
      () => document.scrollingElement!.scrollHeight <= window.innerHeight,
    )
    expect(fits).toBe(true)
  })
}

test('a student signs in on the welcome page and goes on to where they were going', async ({
  page,
}) => {
  await mockSupabase(page)
  await page.goto('/welcome?role=student&mode=in&next=/badges')
  const form = page.getByTestId('welcome-student')
  await form.getByLabel('Email').fill('learner@example.com')
  await form.getByLabel(/^Password/).fill('a-good-password')
  await form.getByRole('button', { name: 'Sign in and get my progress back' }).click()
  // The path itself: the welcome URL's ?next=/badges would match /\/badges$/ at once.
  await expect(page).toHaveURL((url) => url.pathname === '/badges')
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
  await welcome(page).getByRole('button', { name: 'Join my class' }).click()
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
