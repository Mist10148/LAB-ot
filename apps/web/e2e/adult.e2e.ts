// Safety with no teacher (solo mode): an S2 lesson asks once whether an adult is there.
import { expect, test } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()

test('an S2 lesson asks a student alone for an adult, and suggests safe lessons on No', async ({
  page,
}) => {
  await open(page, '/lessons/red-cabbage-ph', { adultAsked: true })
  await expect(page.getByText('Is an adult with you?')).toBeVisible()
  const start = page.getByRole('button', { name: 'Start' })
  await expect(start).toBeDisabled()

  await page.getByRole('button', { name: 'No', exact: true }).click()
  await expect(page.getByText('Try one of these safe experiments instead:')).toBeVisible()
  await expect(page.getByRole('link', { name: /baking soda balloon/i }).first()).toBeVisible()
  await expect(start).toBeDisabled()

  await page.getByRole('button', { name: 'Yes, an adult is here' }).click()
  await expect(start).toBeEnabled()
  // Asked once per lesson: the answer is kept.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Yes, an adult is here' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('an S1 lesson starts without the question', async ({ page }) => {
  await open(page, '/lessons/baking-soda-balloon', { adultAsked: true })
  await expect(page.getByText('Is an adult with you?')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Start' })).toBeEnabled()
})
