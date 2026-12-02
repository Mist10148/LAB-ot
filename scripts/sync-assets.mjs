// Copies runtime assets into apps/web/public before dev/build.
// (Lesson content is bundled directly via the @content alias.)
//  - onnxruntime-web wasm/mjs binaries -> public/ort/
//    Only the build the detector imports (`onnxruntime-web/webgpu`, which uses the
//    "asyncify" binary for both WebGPU and the WASM fallback). The other variants
//    (plain, jsep, jspi) are ~62 MB the app never loads, so they are not deployed.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pub = join(root, 'apps/web/public')
const require = createRequire(join(root, 'apps/web/package.json'))

// The package does not export package.json, so locate dist/ from its main entry.
const entry = require.resolve('onnxruntime-web')
const ortDist = entry.slice(0, entry.lastIndexOf('dist') + 4)
const USED = /^ort-wasm-simd-threaded\.asyncify\.(wasm|mjs)$/
mkdirSync(join(pub, 'ort'), { recursive: true })
// Remove stale variants copied by older versions of this script.
for (const f of readdirSync(join(pub, 'ort'))) if (!USED.test(f)) rmSync(join(pub, 'ort', f))
let n = 0
for (const f of readdirSync(ortDist)) {
  if (USED.test(f)) {
    cpSync(join(ortDist, f), join(pub, 'ort', f))
    n++
  }
}

console.log(`sync-assets: copied ${n} onnxruntime-web files to public/ort/`)
