// Phones stay responsive while scanning (docs/plans/scan-accuracy.md §10, P8-98): the
// Finder scans a fake camera panning across three beakers on an emulated mid-range and a
// low-end Android phone (CPU slowed 4× and 6×, their core and memory counts, so the scan
// picks that tier: no tiles, lab model every 3rd frame). It reports the detector's time
// per frame and the page's frame gaps (UI responsiveness) to TESTING §2.2. Report only:
// runner speed varies.
import { expect, test, devices } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PROFILES = [
  { name: 'mid-range Android', rate: 4, cores: 4, memory: 4 },
  { name: 'low-end Android', rate: 6, cores: 2, memory: 2 },
] as const

test.use({ ...devices['Pixel 7'] })
// Measured locally: the CI container's dev server has no ONNX Runtime files (they are
// copied by the build's prebuild step, as B-160 found), and runner speed varies anyway.
test.skip(!!process.env.CI, 'frame time is measured on a local machine (TESTING §2.2)')

for (const p of PROFILES) {
  test(`scan frame time on a ${p.name} (CPU ×${p.rate})`, async ({ page }, info) => {
    test.setTimeout(240_000)
    const path = fileURLToPath(
      new URL('../e2e/fixtures/chemeq25-three-beakers.jpg', import.meta.url),
    )
    const image = `data:image/jpeg;base64,${readFileSync(path).toString('base64')}`
    await page.addInitScript(
      ({ source, cores, memory }) => {
        Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => cores })
        Object.defineProperty(navigator, 'deviceMemory', { get: () => memory })
        // A returning user: the first-launch privacy notice was accepted (e2e/helpers.ts).
        const raw = localStorage.getItem('sinag-settings')
        const saved = raw ? JSON.parse(raw) : { state: {}, version: 3 }
        saved.state = { ...saved.state, privacyAccepted: true }
        localStorage.setItem('sinag-settings', JSON.stringify(saved))
        navigator.mediaDevices.getUserMedia = async () => {
          const img = new Image()
          img.src = source
          await img.decode()
          const canvas = document.createElement('canvas')
          canvas.width = 640
          canvas.height = 480
          const ctx = canvas.getContext('2d')!
          let x = 0
          let step = 20
          const draw = () => {
            ctx.drawImage(img, x, 0, 640, 480, 0, 0, 640, 480)
            if (x + step > img.width - 640 || x + step < 0) step = -step
            x += step
          }
          draw()
          setInterval(draw, 100)
          return canvas.captureStream(10)
        }
        // Frame gaps of the page itself while the detector runs in its worker.
        const gaps: number[] = []
        let last = 0
        const tick = (t: number) => {
          if (last) gaps.push(t - last)
          last = t
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
        ;(window as unknown as { __gaps: number[] }).__gaps = gaps
      },
      { source: image, cores: p.cores, memory: p.memory },
    )
    await page.goto('/finder')
    await page.getByRole('button', { name: 'Scan table' }).click()
    const status = page.getByText(/(WASM|WEBGPU)[^·]* · \d+ ms/)
    await expect(status).toBeVisible({ timeout: 120_000 })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: p.rate })
    await page.evaluate(() => ((window as unknown as { __gaps: number[] }).__gaps.length = 0))
    const ms: number[] = []
    for (let i = 0; i < 15; i++) {
      await page.waitForTimeout(1000)
      const text = (await status.textContent()) ?? ''
      const m = /(\d+) ms/.exec(text)
      if (m) ms.push(Number(m[1]))
    }
    const gaps = await page.evaluate(() => (window as unknown as { __gaps: number[] }).__gaps)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    const sorted = [...gaps].sort((a, b) => a - b)
    const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0
    const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0
    const line = `${p.name}, CPU ×${p.rate}: detector ${median(ms)} ms per frame (median of the readout), page frame gap p95 ${p95.toFixed(0)} ms, ${((1000 * gaps.length) / 15000).toFixed(0)} page frames/s`
    info.annotations.push({ type: 'scan', description: line })
    console.log(line)
    expect(gaps.length).toBeGreaterThan(0)
  })
}
