// The Lab Book (P8-187–191): starting a virtual lesson notes its bench tools, finishing it
// marks the lesson done with what it teaches, and the Lab Book shows both after a reload
// (nothing new is stored: it is all worked out from the lesson's own events and session).
import { expect, test } from '@playwright/test'
import { contrast, noHorizontalScroll, trackErrors } from './helpers'
import { completeStep, startVirtual, stepNumber } from './lesson'

trackErrors()

// Today's Lab Book page, which people get with the journal flag off (on by default since
// P8-331; the journal is journal.e2e.ts): the 4174 build has the flags off.
test.use({ baseURL: 'http://localhost:4174' })

test('a finished virtual lesson and its tools show in the Lab Book', async ({ page }) => {
  test.setTimeout(150_000)
  await page.addInitScript(() => {
    // The 2D bench: quicker, and the same lesson events.
    const raw = localStorage.getItem('sinag-settings')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
    if (saved.state.benchView === undefined) {
      saved.state.benchView = '2d'
      localStorage.setItem('sinag-settings', JSON.stringify(saved))
    }
  })
  await startVirtual(page)
  // Starting the lesson puts its bench tools in the Lab Book, with a note.
  await expect(
    page.getByRole('status').getByText(/New in your Lab Book: .*Clear plastic cup/),
  ).toBeVisible({
    timeout: 15_000,
  })
  for (let guard = 0; guard < 20 && !/\/summary\//.test(page.url()); guard++) {
    const n = await stepNumber(page)
    await completeStep(page, n)
    const check = page.getByRole('button', { name: 'Check my step' })
    if (await check.isVisible()) await check.click()
    const next = page.getByRole('button', { name: /^(Next|Finish)/ })
    await expect(next, `step ${n} should pass`).toBeEnabled({ timeout: 10_000 })
    await next.click()
    await expect
      .poll(async () => /\/summary\//.test(page.url()) || (await stepNumber(page)) !== n)
      .toBe(true)
  }
  await expect(page).toHaveURL(/\/summary\//)

  await page.goto('/labbook?tab=lessons')
  await expect(page.getByText(/1 of 8 lessons done/)).toBeVisible()
  const lesson = page.getByRole('listitem').filter({ hasText: 'Natural pH Indicator: Red Cabbage' })
  await expect(lesson.getByText('Done')).toBeVisible()
  await expect(lesson.getByText(/What you learned:.*indicator changes colour/)).toBeVisible()
  await expect(lesson.getByRole('link', { name: /Play .* again/ })).toBeVisible()

  await page.getByRole('tab', { name: /Tools/ }).click()
  await expect(page).toHaveURL(/tab=tools/)
  await expect(page.getByText(/3 of 11 tools found/)).toBeVisible()
  const jar = page.getByRole('listitem').filter({ hasText: 'Glass jar' })
  await expect(jar.getByText('On the virtual bench')).toBeVisible()
  await jar.getByText('How to use it').click()
  await expect(jar.getByText('Close the lid when you are done.')).toBeVisible()
  // A tool not found yet says where to find it.
  await expect(
    page
      .getByRole('listitem')
      .filter({ hasText: 'Dropper' })
      .getByText(/Used in Starch Test/),
  ).toBeVisible()
  // Search narrows the list.
  await page.getByRole('searchbox', { name: 'Search the Lab Book' }).fill('jar')
  await expect(page.getByRole('tabpanel').locator(':scope > ul > li')).toHaveCount(1)
  await noHorizontalScroll(page)
  await contrast(page)
})
