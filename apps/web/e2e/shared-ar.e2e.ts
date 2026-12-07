import { chromium, expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHelper } from '../../../scripts/shared-ar-helper.mjs'
import { FAKE_CAMERA } from './browserArgs'
import { goToStep } from './lesson'
import { open } from './helpers'

const video = fileURLToPath(new URL('./fixtures/mat.y4m', import.meta.url))
test.use({
  permissions: ['camera'],
  launchOptions: { args: [...FAKE_CAMERA, `--use-file-for-fake-video-capture=${video}`] },
})

test('two contexts join, hand off, recover and keep the lesson', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'One pair of contexts covers the room protocol')
  test.setTimeout(360_000)
  const helper = createHelper()
  await new Promise<void>((resolve) => helper.listen(0, '127.0.0.1', resolve))
  const address = `127.0.0.1:${(helper.address() as { port: number }).port}`
  const first = await browser.newContext({ permissions: ['camera', 'local-network-access'] })
  // Rotate each YUV plane for the view from the other side of the physical mat.
  const dir = mkdtempSync(join(tmpdir(), 'labot-mat-'))
  const source = readFileSync(video)
  const headerEnd = source.indexOf('\n') + 1
  const ySize = 640 * 480
  const frameBytes = (ySize * 3) / 2
  const oppositeFrames: Buffer[] = [source.subarray(0, headerEnd)]
  for (let offset = headerEnd; offset < source.length; offset += 6 + frameBytes) {
    const frame = source.subarray(offset + 6, offset + 6 + frameBytes)
    oppositeFrames.push(
      Buffer.from('FRAME\n'),
      Buffer.from(frame.subarray(0, ySize)).reverse(),
      Buffer.from(frame.subarray(ySize, (ySize * 5) / 4)).reverse(),
      Buffer.from(frame.subarray((ySize * 5) / 4)).reverse(),
    )
  }
  const oppositeVideo = join(dir, 'opposite.y4m')
  writeFileSync(oppositeVideo, Buffer.concat(oppositeFrames))
  const oppositeBrowser = await chromium.launch({
    channel: process.env.PW_CHANNEL || undefined,
    args: [...FAKE_CAMERA, `--use-file-for-fake-video-capture=${oppositeVideo}`],
  })
  const second = await oppositeBrowser.newContext({
    permissions: ['camera', 'local-network-access'],
  })
  try {
    const config = JSON.parse(
      readFileSync(fileURLToPath(new URL('../../../vercel.json', import.meta.url)), 'utf8'),
    )
    const csp = config.headers[0].headers.find(
      (header: { key: string }) => header.key === 'Content-Security-Policy',
    ).value as string
    for (const context of [first, second]) {
      await context.route('**/*', async (route) => {
        if (!route.request().isNavigationRequest()) return route.continue()
        const response = await route.fetch()
        return route.fulfill({
          response,
          headers: { ...response.headers(), 'content-security-policy': csp },
        })
      })
    }
    const host = await first.newPage()
    const guest = await second.newPage()
    await guest.addInitScript(() => {
      const raw = localStorage.getItem('sinag-settings')
      const saved = raw ? JSON.parse(raw) : { state: {}, version: 4 }
      saved.state.graphics = {
        ...saved.state.graphics,
        preset: 'low',
        fitToMat: false,
        physics: 'realistic',
      }
      localStorage.setItem('sinag-settings', JSON.stringify(saved))
    })
    await open(host, '/lessons/red-cabbage-ph', { bench3d: true })
    await host.getByRole('radio', { name: /Virtual/ }).click()
    await host.getByRole('button', { name: 'Host a room' }).click()
    const events = (page: typeof host) =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open('sinag-lab')
            request.onerror = () => reject(request.error)
            request.onsuccess = () => {
              const db = request.result
              const count = db.transaction('events').objectStore('events').count()
              count.onsuccess = () => {
                resolve(count.result)
                db.close()
              }
              count.onerror = () => reject(count.error)
            }
          }),
      )
    await host.getByLabel('Helper address').fill(address)
    await host.getByRole('button', { name: 'Host a room' }).click()
    await expect(host.getByText(/Room code: \d{6}/)).toBeVisible()
    const code = (await host.getByText(/Room code: \d{6}/).textContent())!.match(/\d{6}/)![0]
    const invite = await host.getByLabel('Invite link').inputValue()
    await open(guest, new URL(invite).pathname + new URL(invite).search, { bench3d: true })
    await guest.getByRole('button', { name: 'Join room' }).click()
    await expect(guest.getByLabel('Helper address')).toHaveValue(`http://${address}`)
    await expect(guest.getByLabel('Room code (for guests)')).toHaveValue(code)
    await guest.getByLabel('Your name (for guests)').fill('Student')
    await guest.getByRole('button', { name: 'Join room' }).click()
    await expect(host.getByText('Student')).toBeVisible()
    await host.getByRole('button', { name: 'Approve guest' }).click()
    await expect(guest.getByText('Mat aligned')).toBeVisible({ timeout: 30_000 })
    await goToStep(host, 5)
    await expect(host.getByText(`Room code: ${code}`)).toBeVisible()
    await expect(host.getByText('Mat aligned')).toBeVisible({ timeout: 30_000 })
    const hostEvents = await events(host)
    const guestEvents = await events(guest)
    const screenX = (page: typeof host) =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __bench3d: { screen: (id: string, lift: number) => { x: number } | null }
            }
          ).__bench3d.screen('cupA', 0)?.x ?? 0,
      )
    const initialHostX = await screenX(host)
    const initialGuestX = await screenX(guest)
    const guestMoves = guest.getByRole('group', { name: /Move Cup A/ })
    await expect(guestMoves.getByRole('button', { name: 'Move right' })).toBeDisabled()
    await host.getByRole('button', { name: 'Give turn' }).click()
    await expect(guestMoves.getByRole('button', { name: 'Move right' })).toBeEnabled()
    await guestMoves.getByRole('button', { name: 'Move right' }).click()
    await expect(host.getByTestId('shared-lab')).toHaveAttribute('data-shared-x', '-109.3')
    await expect
      .poll(async () => Math.abs((await screenX(host)) - initialHostX))
      .toBeGreaterThan(0.5)
    await expect
      .poll(async () => Math.abs((await screenX(guest)) - initialGuestX))
      .toBeGreaterThan(0.5)
    expect(
      ((await screenX(host)) - initialHostX) * ((await screenX(guest)) - initialGuestX),
    ).toBeLessThan(0)
    await second.setOffline(true)
    await expect(guest.getByText(/Connection lost/)).toBeVisible({ timeout: 15_000 })
    await second.setOffline(false)
    await expect(guest.getByText('Connected to the local room')).toBeVisible({ timeout: 15_000 })
    await expect(guest.getByTestId('shared-lab')).toHaveAttribute('data-shared-x', '-109.3')
    expect(await events(host)).toBe(hostEvents)
    expect(await events(guest)).toBe(guestEvents)
    await guest.locator('[data-testid="bench-3d"] video').evaluate((video) => {
      const track = ((video as HTMLVideoElement).srcObject as MediaStream).getVideoTracks()[0]
      track.enabled = false
    })
    await expect(
      guest.getByText('Point your camera at the mat to line up again.').first(),
    ).toBeVisible({ timeout: 15_000 })
    await expect(guestMoves.getByRole('button', { name: 'Move right' })).toBeDisabled()
    await guest.locator('[data-testid="bench-3d"] video').evaluate((video) => {
      const track = ((video as HTMLVideoElement).srcObject as MediaStream).getVideoTracks()[0]
      track.enabled = true
    })
    await expect(guest.getByText('Mat aligned')).toBeVisible({ timeout: 20_000 })
    await expect(guest.getByTestId('shared-lab')).toHaveAttribute('data-shared-x', '-109.3')
    const box = (await guest.getByTestId('bench-3d').boundingBox())!
    await guest.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.55)
    await guest.mouse.down()
    await guest.mouse.move(box.x + box.width * 0.56, box.y + box.height * 0.58, { steps: 3 })
    await guest.mouse.up()
    await expect(host.getByTestId('shared-lab')).not.toHaveAttribute('data-shared-x', '-109.3')
    await host.getByRole('button', { name: 'End room and continue on this phone' }).click()
    await expect(host.getByText(/Cup A: calamansi/)).toBeVisible()
    await expect(guest.getByText(/room is unavailable/)).toBeVisible({ timeout: 15_000 })
  } finally {
    await first.close()
    await second.close()
    await oppositeBrowser.close()
    unlinkSync(oppositeVideo)
    rmdirSync(dir)
    await new Promise<void>((resolve) => helper.close(() => resolve()))
  }
})
