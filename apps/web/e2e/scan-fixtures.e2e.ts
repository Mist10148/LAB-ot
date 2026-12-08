// P8-211: the kit check with recorded detections. The :4175 build has VITE_E2E_DETECTIONS on,
// so once a test sets `window.__sinagDetections` the detector answers every frame with that
// recorded frame (src/features/detection/fixtureWorker.ts) instead of running the model. This
// tests what the app does with the boxes (tiers a, b and hand, docs/COMPUTER-VISION.md §4.4a),
// not how well the model finds them (camera.e2e.ts and scan-multi.e2e.ts do that).
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { open, trackErrors } from './helpers'

trackErrors()

interface Case {
  lesson: string
  /** Kit-check rows the camera should see. */
  seen: RegExp[]
  /** "What's in it?" choices: exactly these, nothing else from the lesson. */
  contents: string[]
  /** Rows that must say "Tick it by hand". */
  hand: RegExp[]
}

const CASES: Case[] = [
  {
    lesson: 'refraction-water',
    seen: [/Clear glass or plastic cup/],
    contents: ['Water'],
    hand: [/^Pencil/],
  },
  {
    lesson: 'starch-iodine-test',
    seen: [/Clear cups/],
    contents: [
      'Diluted iodine (1 part povidone-iodine, 10 parts water)',
      'Rice washing water',
      'Kamote or cassava water',
      'Plain water',
      'Sugar water',
    ],
    hand: [],
  },
  {
    lesson: 'baking-soda-balloon',
    seen: [/Empty plastic bottle/],
    contents: ['Baking soda (2 teaspoons)', 'Vinegar (1/3 cup)'],
    hand: [/^Balloon/],
  },
  {
    lesson: 'magnet-properties',
    seen: [/Metal spoon/],
    contents: [],
    hand: [/^Magnet/, /^Paper clips/, /^Coins/],
  },
]

test.describe('kit check with recorded detections (P8-211)', () => {
  test.use({ baseURL: 'http://localhost:4175' })

  for (const c of CASES)
    test(`${c.lesson}: scan, "What's in it?" and hand ticks`, async ({ page }) => {
      test.setTimeout(90_000)
      const fixture = JSON.parse(
        readFileSync(
          fileURLToPath(new URL(`./fixtures/detections/${c.lesson}.json`, import.meta.url)),
          'utf8',
        ),
      ) as { frame: unknown }
      await page.addInitScript((frame) => {
        ;(window as unknown as { __sinagDetections: unknown }).__sinagDetections = frame
        // A plain grey table: the boxes come from the recorded frame, not from the picture.
        navigator.mediaDevices.getUserMedia = async () => {
          const canvas = document.createElement('canvas')
          canvas.width = 640
          canvas.height = 480
          const ctx = canvas.getContext('2d')!
          const draw = () => {
            ctx.fillStyle = 'rgb(205,208,212)'
            ctx.fillRect(0, 0, 640, 480)
          }
          draw()
          const stream = canvas.captureStream(10)
          const timer = setInterval(draw, 100)
          stream.getVideoTracks()[0].addEventListener('ended', () => clearInterval(timer))
          return stream
        }
      }, fixture.frame)

      await open(page, `/lessons/${c.lesson}`)
      await page.getByRole('radio', { name: /Improvised/ }).click()
      await page.getByRole('button', { name: 'Start' }).click()
      await expect(page).toHaveURL(/\/play\//)
      await page.getByRole('button', { name: 'Scan with the camera (optional)' }).click()
      const main = page.locator('main')

      // Tier a: the camera sees the containers and tools it really can.
      for (const row of c.seen)
        await expect(
          main
            .locator('li', { has: page.getByRole('checkbox', { name: row }) })
            .getByText(/The camera sees/),
        ).toBeVisible({ timeout: 45_000 })

      // Tier b: "What's in it?" lists only this lesson's liquids and powders.
      const ask = main.locator('[data-contents-ask]')
      if (c.contents.length) {
        await expect(ask.getByText(/What's in it\?/).first()).toBeVisible({ timeout: 20_000 })
        const choices = ask.locator('li').first().getByRole('button')
        await expect(choices).toHaveCount(c.contents.length)
        for (const name of c.contents)
          await expect(choices.filter({ hasText: name })).toHaveCount(1)
        // Picking one confirms that row as the group's answer.
        await ask.locator('li').first().getByRole('button', { name: c.contents[0] }).click()
        await expect(page.getByRole('checkbox', { name: c.contents[0] })).toBeChecked()
      } else {
        await expect(ask.locator('li')).toHaveCount(0)
      }

      // Hand tier: items no shipped model knows say so, and are not shown as missed scans.
      for (const row of c.hand)
        await expect(
          main
            .locator('li', { has: page.getByRole('checkbox', { name: row }) })
            .locator('[data-scan-route="hand"]'),
        ).toBeVisible()

      // The lesson starts once the group ticks the rest by hand.
      for (const box of await main.getByRole('checkbox').all())
        if (!(await box.isChecked())) await box.check()
      await page.getByRole('button', { name: 'Stop the scan' }).click()
      const start = page.getByRole('button', { name: 'Start the lesson' })
      await expect(start).toBeEnabled()
      await start.click()
      await expect(page.getByText(/Step 1 of \d+/)).toBeVisible()
    })
})
