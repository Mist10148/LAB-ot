// Switching how the bench is worked mid-lesson (P8-181): Touch & mouse → Buttons → View
// only → Touch & mouse on step 2 keeps the step, the pours already made and the colours.
import { expect, test, type Page } from '@playwright/test'
import { trackErrors } from './helpers'
import { goToStep, startVirtual, stepNumber } from './lesson'

trackErrors()

async function chooseMode(page: Page, name: string) {
  await page.getByRole('button', { name: 'Bench tools' }).click()
  const sheet = page.getByRole('dialog', { name: 'Bench tools' })
  await sheet
    .getByRole('group', { name: 'How you work the bench' })
    .getByRole('button', { name, exact: true })
    .click()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
}

test('switching modes mid-step keeps the step and the pours', async ({ page }) => {
  await startVirtual(page)
  await goToStep(page, 2)
  const main = page.locator('main')
  // Touch & mouse (the default): pour into cup A with its button.
  await main.getByRole('button', { name: 'Pour into Cup A' }).click()
  await expect(page.getByText(/Cup A: purple/)).toBeVisible()

  await chooseMode(page, 'Buttons')
  expect(await stepNumber(page)).toBe(2)
  // Buttons: the keyboard pours too (3 is the third cup).
  await main.getByRole('button', { name: 'Pour into Cup B' }).focus()
  await page.keyboard.press('3')
  await expect(page.getByText(/Cup C: purple/)).toBeVisible()

  await chooseMode(page, 'View only')
  await expect(main.getByRole('button', { name: /Pour into/ })).toHaveCount(0)
  expect(await stepNumber(page)).toBe(2)
  await expect(page.getByText(/Cup A: purple/)).toBeVisible()

  await chooseMode(page, 'Touch & mouse')
  await main.getByRole('button', { name: 'Pour into Cup B' }).click()
  await expect(page.getByText(/Cup B: purple/)).toBeVisible()
  // The step still passes and the lesson moves on.
  await goToStep(page, 3)
  expect(await stepNumber(page)).toBe(3)
})
