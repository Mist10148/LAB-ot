// Copies runtime assets into apps/web/public before dev/build:
//  - onnxruntime-web wasm/mjs binaries -> public/ort/
//  - lesson content (lessons/**) -> public/lessons/
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pub = join(root, 'apps/web/public')
const require = createRequire(join(root, 'apps/web/package.json'))

const ortDist = dirname(require.resolve('onnxruntime-web/package.json')) + '/dist'
mkdirSync(join(pub, 'ort'), { recursive: true })
let n = 0
for (const f of readdirSync(ortDist)) {
  if (/^ort-wasm-simd-threaded.*\.(wasm|mjs)$/.test(f)) {
    cpSync(join(ortDist, f), join(pub, 'ort', f))
    n++
  }
}

const lessons = join(root, 'lessons')
if (existsSync(lessons)) {
  cpSync(lessons, join(pub, 'lessons'), { recursive: true })
}
console.log(`sync-assets: copied ${n} ORT files and lessons/`)
