// Copies runtime assets into apps/web/public before dev/build.
// (Lesson content is bundled directly via the @content alias.)
//  - onnxruntime-web wasm/mjs binaries -> public/ort/
//    Only the build the detector imports (`onnxruntime-web/webgpu`, which uses the
//    "asyncify" binary for both WebGPU and the WASM fallback). The other variants
//    (plain, jsep, jspi) are ~62 MB the app never loads, so they are not deployed.
//    They go under public/ort/<version>/ so an upgrade changes the URL: the service worker
//    caches runtime files "cache first", and a new worker must never load an old binary.
//  - @mediapipe/tasks-vision wasm -> public/mediapipe/<version>/ (Hand mode, P8-179). Only
//    the SIMD build: every browser that runs the rest of LAB-ot has WebAssembly SIMD, and
//    without it Hand mode says so and the bench stays on Touch & mouse. Never precached;
//    downloaded the first time Hand mode is turned on. The hand model itself is committed
//    in public/models/.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pub = join(root, 'apps/web/public')
const require = createRequire(join(root, 'apps/web/package.json'))

// The package does not export package.json, so locate dist/ from its main entry.
const entry = require.resolve('onnxruntime-web')
const ortDist = entry.slice(0, entry.lastIndexOf('dist') + 4)
const version = JSON.parse(readFileSync(join(ortDist, '..', 'package.json'), 'utf8')).version
const USED = /^ort-wasm-simd-threaded\.asyncify\.(wasm|mjs)$/
const ortDir = join(pub, 'ort')
mkdirSync(join(ortDir, version), { recursive: true })
// Remove other versions and the unversioned files older versions of this script copied.
for (const f of readdirSync(ortDir)) if (f !== version) rmSync(join(ortDir, f), { recursive: true })
let n = 0
for (const f of readdirSync(ortDist)) {
  if (USED.test(f)) {
    cpSync(join(ortDist, f), join(ortDir, version, f))
    n++
  }
}
// Both the .wasm and the .mjs must be there: if a runtime update renames them, fail the
// build here instead of shipping a detector that breaks at run time. (The old check tested
// a folder this script had just created, so it could never fail.)
if (n < 2) throw new Error(`sync-assets: expected 2 onnxruntime-web files, copied ${n}`)

console.log(`sync-assets: copied ${n} onnxruntime-web ${version} files to public/ort/${version}/`)

// MediaPipe tasks-vision for Hand mode (P8-179).
const mpEntry = require.resolve('@mediapipe/tasks-vision')
const mpRoot = mpEntry.slice(0, mpEntry.lastIndexOf('tasks-vision') + 'tasks-vision'.length)
const mpVersion = JSON.parse(readFileSync(join(mpRoot, 'package.json'), 'utf8')).version
const mpDir = join(pub, 'mediapipe')
mkdirSync(join(mpDir, mpVersion), { recursive: true })
for (const f of readdirSync(mpDir)) if (f !== mpVersion) rmSync(join(mpDir, f), { recursive: true })
let m = 0
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  cpSync(join(mpRoot, 'wasm', f), join(mpDir, mpVersion, f))
  m++
}
console.log(
  `sync-assets: copied ${m} @mediapipe/tasks-vision ${mpVersion} files to public/mediapipe/${mpVersion}/`,
)
