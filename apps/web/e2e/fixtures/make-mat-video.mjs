// Writes e2e/fixtures/mat.y4m: a camera's view of the printed reference mat, tilted, for
// Chrome's fake camera (--use-file-for-fake-video-capture). The marker-anchored overlay
// test (P5-04) finds the mat in it. Re-run after changing the mat layout:
//   node apps/web/e2e/fixtures/make-mat-video.mjs
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const overhead = process.argv.includes('--overhead')
const web = resolve(here, '../..')
const server = await createServer({
  root: web,
  configFile: join(web, 'vite.config.ts'),
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
})
try {
  const { photoOfPlane, markerShade } = await server.ssrLoadModule(
    '/src/features/markers/synthetic.ts',
  )
  const { MAT, MAT_CORNERS, matMarkerOrigin } = await server.ssrLoadModule(
    '/src/features/print/matLayout.ts',
  )
  const W = 640
  const H = 480
  const img = photoOfPlane({
    width: W,
    height: H,
    plane: MAT.page,
    // Seen from in front and above: the far (top) edge is shorter.
    corners: overhead
      ? [
          { x: 105, y: 88 },
          { x: 535, y: 88 },
          { x: 535, y: 392 },
          { x: 105, y: 392 },
        ]
      : [
          { x: 120, y: 110 },
          { x: 520, y: 110 },
          { x: 600, y: 420 },
          { x: 40, y: 420 },
        ],
    shade: (p) => {
      for (const c of MAT_CORNERS) {
        const s = markerShade(MAT.markerIds[c], matMarkerOrigin(c), MAT.marker.size, p)
        if (s) return s
      }
      return null
    },
    background: [150, 130, 110],
  })
  // RGB → YUV 4:2:0 (BT.601, full range), two identical frames (Chrome loops the file).
  const Y = new Uint8Array(W * H)
  const U = new Uint8Array((W / 2) * (H / 2))
  const V = new Uint8Array((W / 2) * (H / 2))
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const [r, g, b] = [img.data[i], img.data[i + 1], img.data[i + 2]]
      Y[y * W + x] = Math.round(0.299 * r + 0.587 * g + 0.114 * b)
      if (x % 2 === 0 && y % 2 === 0) {
        const j = (y / 2) * (W / 2) + x / 2
        U[j] = Math.round(128 - 0.168736 * r - 0.331264 * g + 0.5 * b)
        V[j] = Math.round(128 + 0.5 * r - 0.418688 * g - 0.081312 * b)
      }
    }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Y, U, V])
  const header = Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`)
  const output = overhead ? 'mat-overhead.y4m' : 'mat.y4m'
  writeFileSync(join(here, output), Buffer.concat([header, frame, frame]))
  console.log(`✔ e2e/fixtures/${output}`)
} finally {
  await server.close()
}
