// Scratch: walk the red-cabbage virtual lesson to step N and screenshot the 3D bench.
import { chromium } from '@playwright/test'
const [base, out, stepArg, view = '3d', w = '1280', h = '900', preset = 'high'] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: +w, height: +h } })
p.on('pageerror', (e) => console.log('PAGEERROR', e.message))
p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)))
await p.addInitScript(([v, pr]) => {
  localStorage.setItem('sinag-privacy-ack', '1')
  const s = JSON.parse(localStorage.getItem('sinag-settings') || '{"state":{},"version":2}')
  s.state.benchView = v
  s.state.graphics = { preset: pr, sharpness: 1.5, antialias: true, realisticGlass: pr === 'high', labels3d: true, animations: true }
  s.state.privacyAccepted = true
  localStorage.setItem('sinag-settings', JSON.stringify(s))
}, [view, preset])
await p.goto(base + '/lessons/red-cabbage-ph')
await p.getByRole('radio', { name: /Virtual/ }).click()
await p.getByRole('button', { name: 'Start' }).click()
const POURS = { 2: ['A', 'B', 'C', 'D', 'E'], 5: ['A'], 6: ['B'], 7: ['C'], 8: ['D'], 9: ['E'] }
const target = +stepArg
for (let guard = 0; guard < 20; guard++) {
  const txt = await p.getByText(/Step \d+ of \d+/).first().textContent()
  const n = +/Step (\d+)/.exec(txt)[1]
  const main = p.locator('main')
  if (n >= target) break
  for (const name of [/I understand/, /confirm done/]) { const bs = main.getByRole('button', { name }); for (let i = await bs.count(); i > 0; i--) await bs.first().click() }
  for (const t of await main.locator('button[aria-pressed="false"]:not([data-bench-view] *)').elementHandles()) if (await t.isVisible()) await t.click()
  for (const box of await main.locator('textarea').all()) await box.fill('Acids and bases.')
  const submit = main.getByRole('button', { name: 'Submit answers' }); if (await submit.isVisible()) await submit.click()
  for (const c of POURS[n] ?? []) await main.getByRole('button', { name: `Pour into Cup ${c}` }).click()
  const chk = p.getByRole('button', { name: 'Check my step' }); if (await chk.isVisible()) await chk.click()
  await p.getByRole('button', { name: /^(Next|Finish)/ }).click()
  await p.waitForTimeout(300)
}
await p.waitForTimeout(3500)
const el = p.locator(view === '3d' ? '[data-testid="bench-3d"]' : '[data-testid="bench-2d"]')
await el.scrollIntoViewIfNeeded()
await el.screenshot({ path: out })
await b.close()
