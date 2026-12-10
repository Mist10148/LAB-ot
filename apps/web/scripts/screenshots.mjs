// README screenshots (P9-05) from the production build, at phone size.
//   npm run build -w apps/web && node apps/web/scripts/screenshots.mjs
// Starts `vite preview`, captures each screen into docs/img/, then stops the server.
// With --bench: the bench gallery and lesson benches into docs/images/bench/ (P8-39).
if (process.argv.includes('--bench')) {
  await import('./bench-screenshots.mjs')
  process.exit(0)
}
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, devices } from '@playwright/test'

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(web, '../../docs/img')
const base = 'http://localhost:4174'
mkdirSync(out, { recursive: true })

const server = spawn('npx vite preview --port 4174 --strictPort', {
  cwd: web,
  shell: true,
  stdio: 'ignore',
})
for (let i = 0; i < 60; i++) {
  if (
    await fetch(base).then(
      (r) => r.ok,
      () => false,
    )
  )
    break
  await new Promise((r) => setTimeout(r, 500))
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined })
const context = await browser.newContext({
  ...devices['Pixel 7'],
  deviceScaleFactor: 1,
  serviceWorkers: 'block',
})
// Every screen as a returning group: the first-run card is accepted before the app loads.
const returning = () => {
  const raw = localStorage.getItem('sinag-settings')
  const saved = raw ? JSON.parse(raw) : { state: {}, version: 2 }
  if (!saved.state?.privacyAccepted) {
    saved.state = { ...saved.state, privacyAccepted: true }
    localStorage.setItem('sinag-settings', JSON.stringify(saved))
  }
}
await context.addInitScript(returning)
const page = await context.newPage()

async function go(path) {
  await page.goto(base + path)
  await page.waitForTimeout(600)
}
// Toasts (like "New in your Lab Book") would cover what the shot is about.
const closeToasts = async () => {
  for (const b of await page.getByRole('button', { name: 'Close' }).all())
    await b.click().catch(() => {})
}
const shot = (name) => page.screenshot({ path: resolve(out, `${name}.png`) })

try {
  await go('/')
  await shot('home')

  await go('/finder')
  await page.getByText("Add items the camera can't see").click()
  for (const item of ['Vinegar', 'Red cabbage', 'Clear cup', 'Spoon'])
    await page
      .getByRole('button', { name: item, exact: true })
      .click()
      .catch(() => {})
  await page
    .locator('section, div', { has: page.getByRole('heading', { name: /Safety check/ }) })
    .getByRole('button', { name: /Bleach/ })
    .first()
    .click()
  await closeToasts()
  // Centre the Stop card so the bottom bar never covers it.
  await page
    .getByRole('alert')
    .first()
    .evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(400)
  await shot('finder-safety')

  await go('/games/never-mix')
  await page
    .getByRole('button', { name: /^(Safe to mix|Never mix)$/ })
    .first()
    .click()
  await shot('never-mix')

  await go('/kit')
  await shot('kit-challenge')

  await go('/missions')
  await shot('missions')

  // The Teacher area's demo dashboard, the page "Try the demo dashboard" opens.
  await go('/teacher/demo')
  await page.getByRole('button', { name: 'Load the demo class' }).click()
  await page.waitForTimeout(1500)
  await shot('teacher')

  // Home on the other two sizes: an iPad in landscape (touch, bottom bar) and a laptop
  // (mouse, top bar with Scan in the middle).
  for (const [name, options] of [
    ['home-tablet', { ...devices['iPad Pro 11 landscape'], deviceScaleFactor: 1 }],
    ['home-laptop', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }],
  ]) {
    const ctx = await browser.newContext({ ...options, serviceWorkers: 'block' })
    await ctx.addInitScript(returning)
    const p = await ctx.newPage()
    await p.goto(base + '/')
    await p.waitForTimeout(800)
    await p.screenshot({ path: resolve(out, `${name}.png`) })
    await ctx.close()
  }
  console.log(`screenshots saved to ${out}`)
} finally {
  await browser.close()
  // On Windows the shell wraps vite, so kill the whole tree before this process exits.
  if (process.platform === 'win32')
    spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  else server.kill()
}
