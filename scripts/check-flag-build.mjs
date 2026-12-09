// Sandbox mode is on by default (P8-114) and `VITE_FEATURE_SANDBOX=false` must still drop its
// pages from the build (B-168). Builds apps/web with the flag off into a temporary folder and
// checks that no sandbox chunk is in it, and that the default build (apps/web/dist, from
// `npm run build`) has them.
// It also checks that the default build has none of Hand mode's chunks (off by default, P8-174)
// and none of the e2e recorded-detections stand-in (P8-211).
// The flags that wait for after the demo (P8-327): the welcome page and the Teacher area are
// raw compares in the router, so the default build has none of their chunks; the Lab Book
// journal's lazy chunk is built but must not be in the first-load set (index.html), and no
// flag-off chunk may be. The full-screen camera has no chunk of its own (inline branches).
//   npm run build && npm run check:flags
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = fileURLToPath(new URL('../apps/web/', import.meta.url))
const SANDBOX_CHUNKS = /^(SandboxPage|SandboxStartPage)-.*\.js$/
// Hand mode is off by default (P8-174): the default build must not carry its code.
const HAND_CHUNKS = /^(HandLayer|handRuntime|hand-tracking)-.*\.js$/

// Raw compares in the router: a default build has none of these at all.
const DROPPED_CHUNKS = /^(WelcomePage|TeacherArea)-.*\.js$/
// Off by default: never in what the first page load fetches.
const NOT_FIRST_LOAD =
  /^(WelcomePage|TeacherArea|LabJournal|LabAssistant|HandLayer|HandCamera|handRuntime|hand-tracking)-.*\.js$/

const chunks = (dir) => (existsSync(dir) ? readdirSync(join(dir, 'assets')) : [])

const fail = (msg) => {
  console.error(`check-flag-build: ${msg}`)
  process.exit(1)
}

const defaults = chunks(join(web, 'dist')).filter((f) => SANDBOX_CHUNKS.test(f))
if (!existsSync(join(web, 'dist'))) fail('run `npm run build` first (apps/web/dist is missing)')
if (defaults.length < 2) fail(`the default build has no sandbox chunks (found: ${defaults})`)
const hand = chunks(join(web, 'dist')).filter((f) => HAND_CHUNKS.test(f))
if (hand.length) fail(`the default build has Hand mode chunks: ${hand.join(', ')}`)
// The e2e detections stand-in (P8-211) exists only in builds with VITE_E2E_DETECTIONS=true.
const fixture = chunks(join(web, 'dist')).filter(
  (f) =>
    f.endsWith('.js') &&
    readFileSync(join(web, 'dist', 'assets', f), 'utf8').includes('__sinagDetections'),
)
if (fixture.length) fail(`the default build has the e2e detections stand-in: ${fixture.join(', ')}`)

const dropped = chunks(join(web, 'dist')).filter((f) => DROPPED_CHUNKS.test(f))
if (dropped.length)
  fail(`the default build has welcome or Teacher area chunks: ${dropped.join(', ')}`)
const html = readFileSync(join(web, 'dist', 'index.html'), 'utf8')
const firstLoad = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)].map((m) => m[1])
if (!firstLoad.length) fail('found no scripts in dist/index.html')
const early = firstLoad.filter((f) => NOT_FIRST_LOAD.test(f))
if (early.length) fail(`the first page load fetches flag-off code: ${early.join(', ')}`)

const off = join(web, 'dist-flag-off')
try {
  execSync(`npx vite build --outDir dist-flag-off --emptyOutDir --logLevel warn`, {
    cwd: web,
    stdio: 'inherit',
    env: { ...process.env, VITE_FEATURE_SANDBOX: 'false' },
  })
  const left = chunks(off).filter((f) => SANDBOX_CHUNKS.test(f))
  if (left.length) fail(`VITE_FEATURE_SANDBOX=false still builds ${left.join(', ')}`)
} finally {
  rmSync(off, { recursive: true, force: true })
}
console.log(
  `check-flag-build: default build has ${defaults.join(', ')} and no Hand mode chunks or e2e detections stand-in; no welcome or Teacher area chunks; none of ${firstLoad.length} first-load scripts is flag-off code; VITE_FEATURE_SANDBOX=false has no sandbox chunks.`,
)
