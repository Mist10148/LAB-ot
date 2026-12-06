// P5-10: Full Kit checks the kit before the guided lesson, by checklist alone, and never
// offers virtual stand-ins. The camera is not started unless the group asks for a scan.
import { expect, test } from '@playwright/test'
import { open, trackErrors } from './helpers'

trackErrors()

test('Full Kit: the checklist gates the start, then steps run without virtual fill', async ({
  page,
}) => {
  await page.addInitScript(() => {
    ;(window as unknown as { __gum: number }).__gum = 0
    const real = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices)
    if (real)
      navigator.mediaDevices.getUserMedia = (c) => {
        ;(window as unknown as { __gum: number }).__gum++
        return real(c)
      }
  })
  await open(page, '/lessons/separating-mixtures')
  await page.getByRole('radio', { name: /Full Kit/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByRole('heading', { name: 'Check your kit first' })).toBeVisible()
  const start = page.getByRole('button', { name: 'Start the lesson' })
  await expect(start).toBeDisabled()
  await expect(page.getByRole('status').filter({ hasText: 'Still to confirm' })).toContainText(
    'Two clear cups',
  )
  // Optional materials are listed but do not block the start.
  await expect(page.getByRole('status').filter({ hasText: 'Still to confirm' })).not.toContainText(
    'Funnel',
  )
  await expect(page.getByRole('button', { name: 'Switch to Improvised' })).toBeVisible()

  for (const name of [/Two clear cups/, /Clean sand/, /Table salt/, /Clean water/, /cotton cloth/])
    await page.getByRole('checkbox', { name }).check()
  await expect(start).toBeEnabled()
  // No camera was needed for the checklist.
  expect(await page.evaluate(() => (window as unknown as { __gum: number }).__gum)).toBe(0)
  await start.click()

  await expect(page.getByRole('heading', { name: 'Set up your cups and cloth' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Add virtual/ })).toHaveCount(0)
  // The confirmed items count in the step.
  await expect(page.getByLabel('Found').first()).toBeVisible()

  // The check is done once: reloading the session goes straight back to the steps.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Set up your cups and cloth' })).toBeVisible()
})

test('Full Kit: switching to Improvised keeps the same session and its progress', async ({
  page,
}) => {
  await open(page, '/lessons/separating-mixtures')
  await page.getByRole('radio', { name: /Full Kit/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByRole('heading', { name: 'Check your kit first' })).toBeVisible()
  const url = page.url()
  await page.getByRole('checkbox', { name: /Clean sand/ }).check()
  await expect(page.getByRole('status').filter({ hasText: 'Still to confirm' })).toContainText(
    'Two clear cups (Cup A for mixing, Cup B for the filtered water): 2 needed, not confirmed yet.',
  )
  await page.getByRole('button', { name: 'Switch to Improvised' }).click()

  // Same session, first step, no restart.
  await expect(page.getByRole('heading', { name: 'Set up your cups and cloth' })).toBeVisible()
  expect(page.url()).toBe(url)
  const db = await page.evaluate(
    () =>
      new Promise<{ sessions: { mode: string; state: { manual: string[] } }[]; starts: number }>(
        (resolve, reject) => {
          const req = indexedDB.open('sinag-lab')
          req.onerror = () => reject(req.error)
          req.onsuccess = () => {
            const tx = req.result.transaction(['sessions', 'events'], 'readonly')
            const s = tx.objectStore('sessions').getAll()
            const e = tx.objectStore('events').getAll()
            tx.oncomplete = () =>
              resolve({
                sessions: s.result,
                starts: e.result.filter((x: { type: string }) => x.type === 'session_started')
                  .length,
              })
          }
        },
      ),
  )
  expect(db.sessions).toHaveLength(1)
  expect(db.sessions[0].mode).toBe('improvised')
  expect(db.sessions[0].state.manual).toContain('sand')
  expect(db.starts).toBe(1)
  // Improvised keeps its own options for missing items; the confirmed sand still counts.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Set up your cups and cloth' })).toBeVisible()
})
