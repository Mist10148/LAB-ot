// P7-26: Paper Mode inside a Virtual lesson, end to end, in the build with the Paper Mode
// flag on (port 4175). A separating-mixtures Virtual session reaches do-filter, shows the
// paper panel, takes a correct setup by hand, passes the setup check and "Check my step",
// and at do-evaporate switches to the on-screen bench and back without losing the step.
// No camera, API key or live model is used: the setup is entered by hand and the AI
// service is not configured in this build. Scanning with a synthetic camera is covered by
// the unit and component tests (PaperScan, scan, usePaperTracking).
import { expect, test, type Locator, type Page } from '@playwright/test'
import { open, trackErrors } from './helpers'
import { stepNumber } from './lesson'

trackErrors()
test.use({ baseURL: 'http://localhost:4175' })

async function openDemoList(page: Page) {
  await page.addInitScript(() => {
    const raw = localStorage.getItem('sinag-settings')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
    saved.state = { ...saved.state, demoList: true }
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  })
  await open(page, '/demo')
}

/** The lesson's two-minute demo (steps predict-all, do-filter, do-evaporate, explain-all). */
async function startDemo(page: Page) {
  await openDemoList(page)
  await page
    .locator('[data-demo-lesson="separating-mixtures"]')
    .getByRole('button', { name: 'Start in Virtual' })
    .click()
  await expect(page).toHaveURL(/\/play\/demo-/)
  await expect(page.getByText('Step 1 of 4')).toBeVisible()
}

/** Answer and acknowledge what a step shows, as the demo e2e does. */
async function answerStep(page: Page) {
  const main = page.locator('main')
  for (const name of [/I understand/, /confirm done/, /is watching/]) {
    const buttons = main.getByRole('button', { name })
    for (let i = await buttons.count(); i > 0; i--) await buttons.first().click()
  }
  for (const toggle of await main
    .locator('button[aria-pressed="false"]:not([data-bench-view] *)')
    .elementHandles())
    if (await toggle.isVisible()) await toggle.click()
  for (const box of await main.locator('textarea').all())
    await box.fill('Because the salt can dissolve in water and the sand cannot, as we saw.')
  const submit = main.getByRole('button', { name: 'Submit answers' })
  if (await submit.isVisible()) await submit.click()
}

const nextButton = (page: Page) => page.getByRole('button', { name: /^(Next|Finish)/ })
const checkButton = (page: Page) => page.getByRole('button', { name: 'Check my step' })

async function goToStep(page: Page, n: number) {
  while ((await stepNumber(page)) < n) {
    // A drawable step is passed on the bench here, with the demo's own pour.
    const bench = page.getByRole('radio', { name: /Use the on-screen bench/ })
    if (await bench.isVisible()) {
      await bench.click()
      const pours = page.locator('main').getByRole('button', { name: /^Pour into Cup B/ })
      await expect(pours.first()).toBeVisible({ timeout: 20_000 })
      for (const b of await pours.all()) await b.click()
    }
    await answerStep(page)
    const check = checkButton(page)
    if (await check.isVisible()) await check.click()
    await expect(nextButton(page)).toBeEnabled({ timeout: 15_000 })
    await nextButton(page).click()
  }
}

/** The paper panel's editor: what is drawn, entered by hand. */
async function enterByHand(page: Page) {
  await page.getByRole('button', { name: 'Enter the setup by hand' }).click()
}

async function addItem(page: Page, type: string, label: string) {
  const add = page.getByLabel('Add a missed item')
  await add.selectOption({ label: type })
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  // The newest item's label field is the last one.
  const labels = page.getByLabel('Label')
  await labels.last().fill(label)
}

async function select(field: Locator, label: string) {
  await field.selectOption({ label })
}

test.describe('Paper Mode in a Virtual lesson (P7-26)', () => {
  test('a correct setup drawn by hand passes the check and opens the step', async ({ page }) => {
    test.setTimeout(240_000)
    await startDemo(page)
    await goToStep(page, 2)
    await expect(page.getByRole('heading', { name: "Draw this step's setup" })).toBeVisible()
    // The step decides the setup: no stage picker, and the step cannot be passed yet.
    await expect(page.getByText(/Which step does your drawing show/)).toHaveCount(0)
    await expect(checkButton(page)).toBeDisabled()

    await enterByHand(page)
    await addItem(page, 'Cup', 'Cup A')
    await addItem(page, 'Cup', 'Cup B')
    await addItem(page, 'Cloth', 'Cloth')
    // The cloth sits over Cup B and above its liquid; Cup A pours into the cloth.
    await select(page.getByLabel('Cloth sits in'), 'Cup B')
    const top = page.getByLabel('From top (mm)')
    await top.last().fill('90')
    await select(page.getByLabel('Poured from'), 'Cup A')
    await select(page.getByLabel(/^Into/), 'Cloth')
    await page.getByRole('button', { name: 'Add pour' }).click()
    await page.getByRole('button', { name: 'Check the setup' }).click()
    await expect(page.getByText('Your drawing of this step passed the setup check')).toBeVisible()

    // The passed drawing can be shown on the bench; the step still needs "Check my step".
    await expect(page.getByRole('button', { name: 'Show it on the bench' })).toBeVisible({
      timeout: 20_000,
    })
    // The safety note is still acknowledged as in any step.
    const ack = page.locator('main').getByRole('button', { name: /I understand/ })
    for (let i = await ack.count(); i > 0; i--) await ack.first().click()
    await expect(checkButton(page)).toBeEnabled()
    await checkButton(page).click()
    await expect(nextButton(page)).toBeEnabled({ timeout: 15_000 })
  })

  test('a wrong setup keeps the step shut and says what to fix', async ({ page }) => {
    test.setTimeout(240_000)
    await startDemo(page)
    await goToStep(page, 2)
    await enterByHand(page)
    await addItem(page, 'Cup', 'Cup A')
    await addItem(page, 'Cloth', 'Cloth')
    await page.getByRole('button', { name: 'Check the setup' }).click()
    // No receiving cup and no pour: the check fails, nothing opens and no replay is offered.
    await expect(page.getByText('Show where the cloth sits')).toBeVisible()
    await expect(checkButton(page)).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Show it on the bench' })).toHaveCount(0)
    await expect(page.getByText('Your drawing of this step passed')).toHaveCount(0)
  })

  test('the on-screen bench is one tap away and the step is kept both ways', async ({ page }) => {
    test.setTimeout(240_000)
    await startDemo(page)
    await goToStep(page, 3)
    await expect(page.getByRole('heading', { name: "Draw this step's setup" })).toBeVisible()
    await page.getByRole('radio', { name: /Use the on-screen bench/ }).click()
    await expect(page.getByRole('heading', { name: "Draw this step's setup" })).toHaveCount(0)
    expect(await stepNumber(page)).toBe(3)
    await page.getByRole('radio', { name: /Draw it on paper/ }).click()
    await expect(page.getByRole('heading', { name: "Draw this step's setup" })).toBeVisible()
    expect(await stepNumber(page)).toBe(3)
    // Choosing the bench is not a pass: "Check my step" is not opened by it.
    await page.getByRole('radio', { name: /Use the on-screen bench/ }).click()
    await expect(page.getByRole('button', { name: 'Show it on the bench' })).toHaveCount(0)
  })
})
