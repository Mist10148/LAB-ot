// Bench screenshots (P8-39, BENCH-ART §12): the developer gallery and a real lesson bench
// at phone (360×800) and desktop (1440×900) size, in 2D and 3D, Low and High, light and
// dark, into docs/images/bench/. Runs against the dev server (the gallery is dev-only).
//   node apps/web/scripts/screenshots.mjs --bench      (PW_CHANNEL=msedge to use Edge)
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(web, '../../docs/images/bench')
const port = 5181
// BENCH_BASE uses a dev server that is already running (Vite allows one per project).
const base = process.env.BENCH_BASE || `http://localhost:${port}`
mkdirSync(out, { recursive: true })

const server = process.env.BENCH_BASE
  ? null
  : spawn(`npx vite --port ${port} --strictPort`, { cwd: web, shell: true, stdio: 'ignore' })
for (let i = 0; i < 120; i++) {
  if (
    await fetch(base).then(
      (r) => r.ok,
      () => false,
    )
  )
    break
  await new Promise((r) => setTimeout(r, 500))
}

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  // Software WebGL, so the 3D bench renders the same on any machine.
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

/** A page with the privacy notice accepted and the bench settings given. */
async function newPage(viewport, settings = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  })
  await context.addInitScript((s) => {
    const saved = JSON.parse(localStorage.getItem('sinag-settings') || '{"state":{},"version":2}')
    Object.assign(saved.state, { privacyAccepted: true }, s)
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  }, settings)
  const page = await context.newPage()
  page.on('pageerror', (e) => console.warn('page error:', e.message))
  return page
}

const DESKTOP = { width: 1440, height: 900 }
const PHONE = { width: 360, height: 800 }

async function gallery() {
  const page = await newPage(DESKTOP)
  const combos = [
    ['high', 'light'],
    ['low', 'light'],
    ['high', 'dark'],
  ]
  for (const [preset, theme] of combos) {
    await page.goto(`${base}/dev/bench-gallery?view=both&preset=${preset}&theme=${theme}&still=1`)
    await page.getByTestId('bench-gallery').waitFor()
    // The app's sticky header would cover the top of each section capture.
    await page.addStyleTag({ content: '.sticky { position: static !important; }' })
    await page.waitForTimeout(4000) // lazy 3D chunk, environment and shadows
    for (const id of ['items', 'levels', 'colours', 'effects']) {
      const section = page.locator(`[data-section="${id}"]`)
      await section.scrollIntoViewIfNeeded()
      await page.waitForTimeout(500)
      await section.screenshot({ path: resolve(out, `gallery-${id}-${preset}-${theme}.png`) })
      console.log(`✔ gallery-${id}-${preset}-${theme}.png`)
    }
  }
  const phone = await newPage(PHONE)
  await phone.goto(
    `${base}/dev/bench-gallery?view=both&preset=high&theme=light&still=1&section=effects`,
  )
  await phone.waitForTimeout(4000)
  await phone.screenshot({ path: resolve(out, 'gallery-effects-phone.png'), fullPage: true })
  console.log('✔ gallery-effects-phone.png')
}

/** Walk the red-cabbage virtual lesson to `target` (pouring with the buttons). */
async function lessonTo(page, target) {
  await page.goto(`${base}/lessons/red-cabbage-ph`)
  await page.getByRole('radio', { name: /Virtual/ }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  const POURS = { 2: ['A', 'B', 'C', 'D', 'E'], 5: ['A'], 6: ['B'], 7: ['C'], 8: ['D'], 9: ['E'] }
  for (let guard = 0; guard < 20; guard++) {
    const text = await page
      .getByText(/Step \d+ of \d+/)
      .first()
      .textContent()
    const n = Number(/Step (\d+)/.exec(text)[1])
    if (n >= target) break
    const main = page.locator('main')
    for (const name of [/I understand/, /confirm done/]) {
      const b = main.getByRole('button', { name })
      for (let i = await b.count(); i > 0; i--) await b.first().click()
    }
    for (const t of await main
      .locator('button[aria-pressed="false"]:not([data-bench-view] *)')
      .elementHandles())
      if (await t.isVisible()) await t.click()
    for (const box of await main.locator('textarea').all()) await box.fill('Acids and bases.')
    const submit = main.getByRole('button', { name: 'Submit answers' })
    if (await submit.isVisible()) await submit.click()
    for (const c of POURS[n] ?? [])
      await main.getByRole('button', { name: `Pour into Cup ${c}` }).click()
    const check = page.getByRole('button', { name: 'Check my step' })
    if (await check.isVisible()) await check.click()
    await page.getByRole('button', { name: /^(Next|Finish)/ }).click()
    await page.waitForTimeout(250)
  }
}

async function lesson() {
  for (const [vp, label] of [
    [PHONE, 'phone'],
    [DESKTOP, 'desktop'],
  ])
    for (const view of ['3d', '2d']) {
      const page = await newPage(vp, {
        benchView: view,
        graphics: {
          preset: 'high',
          sharpness: 1.5,
          antialias: true,
          realisticGlass: true,
          labels3d: true,
          animations: true,
        },
      })
      await lessonTo(page, 9)
      // Step 9 (cup E): the four cups before it already show their colours.
      await page.locator('main').getByRole('button', { name: 'Pour into Cup E' }).click()
      await page.waitForTimeout(view === '3d' ? 4500 : 1800)
      const bench = page.getByTestId(view === '3d' ? 'bench-3d' : 'bench-2d')
      await bench.scrollIntoViewIfNeeded()
      await bench.screenshot({ path: resolve(out, `lesson-${view}-${label}.png`) })
      console.log(`✔ lesson-${view}-${label}.png`)
      await page.context().close()
    }
}

try {
  if (!process.argv.includes('--lesson-only')) await gallery()
  if (!process.argv.includes('--gallery-only')) await lesson()
} finally {
  await browser.close()
  if (server) {
    server.kill()
    if (process.platform === 'win32')
      spawn('taskkill', ['/pid', String(server.pid), '/f', '/t'], { stdio: 'ignore' })
  }
}
