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
const page = await context.newPage()

async function go(path) {
  await page.goto(base + path)
  const ok = page.getByRole('button', { name: "OK, let's start" })
  if (await ok.isVisible({ timeout: 2500 }).catch(() => false)) await ok.click()
  await page.waitForTimeout(600)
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
  await page
    .getByText(/Never mix .* chlorine gas/)
    .first()
    .scrollIntoViewIfNeeded()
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

  await go('/teacher')
  await page.getByRole('button', { name: 'Load demo data' }).click()
  await page
    .getByRole('heading', { name: /Groups/ })
    .first()
    .waitFor()
  await page.waitForTimeout(800)
  await shot('teacher')
  console.log(`screenshots saved to ${out}`)
} finally {
  await browser.close()
  // On Windows the shell wraps vite, so kill the whole tree before this process exits.
  if (process.platform === 'win32')
    spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  else server.kill()
}
