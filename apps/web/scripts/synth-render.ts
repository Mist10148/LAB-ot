/**
 * Renders synthetic training pictures (P8-141, docs/plans/detection-data.md §3) from the
 * development page /dev/synth: one seeded scene per picture, the bench's own 3D items with
 * their exact boxes. Writes <out>/<seed>.png and <out>/<seed>.json ({width, height, boxes:
 * [{item, x1, y1, x2, y2}]}); ml/data/import_synthetic.py turns them into YOLO labels.
 *
 *   npx vite --port 5191 &     (the development server)
 *   node --experimental-strip-types scripts/synth-render.ts --from=1 --count=1500 --out=../../ml/datasets/synthetic-raw
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const arg = (name: string, fallback: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
const from = Number(arg('from', '1'))
const count = Number(arg('count', '20'))
const out = arg('out', '../../ml/datasets/synthetic-raw')
const base = arg('url', 'http://localhost:5191')
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1000, height: 900 } })
await page.addInitScript(() => {
  const saved = JSON.parse(localStorage.getItem('sinag-settings') || '{"state":{},"version":2}')
  Object.assign(saved.state, { privacyAccepted: true })
  localStorage.setItem('sinag-settings', JSON.stringify(saved))
})
let done = 0
for (let seed = from; seed < from + count; seed++) {
  await page.goto(`${base}/dev/synth?seed=${seed}&size=640`)
  await page.waitForFunction(() => window.__synth?.ready, null, { timeout: 60_000 })
  const meta = await page.evaluate(() => window.__synth)
  const canvas = page.getByTestId('synth').locator('canvas')
  await canvas.screenshot({ path: join(out, `${seed}.png`) })
  writeFileSync(join(out, `${seed}.json`), JSON.stringify(meta))
  if (++done % 50 === 0) console.log(`${done} rendered`)
}
await browser.close()
console.log(`synth-render: ${done} pictures in ${out}`)
