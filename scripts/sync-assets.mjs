// Copies runtime assets into apps/web/public before dev/build.
// (Lesson content is bundled directly via the @content alias.)
//  - onnxruntime-web wasm/mjs binaries -> public/ort/
import { cpSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pub = join(root, 'apps/web/public')
const require = createRequire(join(root, 'apps/web/package.json'))

// The package does not export package.json, so locate dist/ from its main entry.
const entry = require.resolve('onnxruntime-web')
const ortDist = entry.slice(0, entry.lastIndexOf('dist') + 4)
mkdirSync(join(pub, 'ort'), { recursive: true })
let n = 0
for (const f of readdirSync(ortDist)) {
  if (/^ort-wasm-simd-threaded.*\.(wasm|mjs)$/.test(f)) {
    cpSync(join(ortDist, f), join(pub, 'ort', f))
    n++
  }
}

console.log(`sync-assets: copied ${n} onnxruntime-web files to public/ort/`)
