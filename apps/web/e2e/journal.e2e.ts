// The Lab Book as a paper journal (P8-301 to P8-306) in the flag build (port 4175, where
// VITE_FEATURE_LAB_JOURNAL is on). The default build keeps the old Lab Book: labbook.e2e.ts.
import { expect, test } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()
test.use({ baseURL: 'http://localhost:4175' })

test('the book opens on its contents, and pages turn by key, button and swipe', async ({
  page,
}) => {
  await open(page, '/labbook')
  const book = page.getByTestId('journal')
  // Board F9: the contents are the first thing you see; on a wide screen they stay on the
  // left beside the page that turns.
  await expect(book.getByRole('heading', { name: 'Contents' })).toBeVisible()
  const status = page.getByText(/^Page \d+ of \d+$/)
  const pageNo = async () => Number(/Page (\d+)/.exec((await status.textContent()) ?? '')?.[1])
  const before = await pageNo()
  await page.keyboard.press('ArrowRight')
  await expect.poll(pageNo).toBeGreaterThan(before)
  const afterKey = await pageNo()
  await page.getByRole('button', { name: 'Previous page' }).click()
  await expect.poll(pageNo).toBeLessThan(afterKey)
  // A swipe to the left turns forward.
  const box = (await book.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * 0.8, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.2, y, { steps: 6 })
  await page.mouse.up()
  await expect.poll(pageNo).toBeGreaterThan(before)
})

test('search jumps to a page, and a page not found yet is pencilled with its hint', async ({
  page,
}) => {
  await open(page, '/labbook')
  // Search is a sheet over the book; the page behind does not turn while it is open.
  await page.getByRole('button', { name: 'Search the Lab Book' }).click()
  const box = page.getByRole('searchbox')
  await expect(box).toBeFocused()
  const status = page.getByText(/^Page \d+ of \d+$/)
  const before = await status.textContent()
  await page.keyboard.press('ArrowRight')
  expect(await status.textContent()).toBe(before)
  await box.fill('vinegar')
  await expect(page.getByText(/\d+ pages? match/)).toBeVisible()
  await page
    .getByRole('button', { name: /^Go to .*vinegar/i })
    .first()
    .click()
  const entry = page
    .getByTestId('journal-page')
    .filter({ hasText: /vinegar/i })
    .first()
  await expect(entry).toBeVisible()
  // A fresh device has found nothing: the page is locked, with how to add it.
  await expect(entry.getByText('Not found yet')).toBeVisible()
  await expect(entry.getByText(/to add this page/)).toBeVisible()
})

test('the ribbons are tabs that jump to their section', async ({ page }) => {
  await open(page, '/labbook')
  const tabs = page.getByRole('tablist', { name: 'Lab Book sections' })
  // Contents has its own tab where it is not already on the left of a spread.
  await expect(tabs.getByRole('tab', { name: 'Materials' })).toBeVisible()
  expect([3, 4]).toContain(await tabs.getByRole('tab').count())
  const lessons = tabs.getByRole('tab', { name: 'Lessons' })
  await lessons.click()
  await expect(lessons).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('journal-page').last()).toBeVisible()
})

test('the lab assistant shows what it will send, and nothing leaves before Ask', async ({
  page,
}) => {
  // Whatever backend .env.local names, nothing real is reached: the function and the
  // anonymous sign-in answer from here.
  const sent: string[] = []
  await page.route('**/functions/v1/ai-teacher', async (route) => {
    sent.push(route.request().postData() ?? '')
    await route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' },
      body: 'data: {"text":"Look at your **Contents** page."}\n\ndata: [DONE]\n\n',
    })
  })
  await page.route('**/auth/v1/**', (route) =>
    route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        access_token: 'e2e',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'e2e',
        user: {
          id: '00000000-0000-0000-0000-000000000000',
          aud: 'authenticated',
          role: 'authenticated',
          is_anonymous: true,
        },
      }),
    }),
  )
  await open(page, '/labbook')
  await page.getByRole('button', { name: 'Lab assistant' }).click()
  const sheet = page.getByTestId('lab-assistant')
  await expect(sheet.getByText('The assistant will see:')).toBeVisible()
  await expect(sheet.getByTestId('lab-assistant-context')).toContainText('My Lab Book')
  expect(sent).toHaveLength(0)
  await sheet.getByRole('button', { name: 'What should I try first?' }).click()
  // With a backend configured the mocked answer shows; without one, the note says so.
  await expect(
    sheet.getByText(/Look at your|lab assistant is not connected yet/).first(),
  ).toBeVisible()
  if (sent.length) {
    const body = JSON.parse(sent[0]) as { kind: string; context: string }
    expect(body.kind).toBe('labbook')
    expect(body.context).toContain('My Lab Book')
  }
})
