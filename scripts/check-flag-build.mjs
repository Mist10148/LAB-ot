// Sandbox mode is on by default (P8-114) and `VITE_FEATURE_SANDBOX=false` must still drop its
// pages from the build (B-168). Builds apps/web with the flag off into a temporary folder and
// checks that no sandbox chunk is in it, and that the default build (apps/web/dist, from
// `npm run build`) has them.
// It also checks that the default build has none of the e2e recorded-detections stand-in (P8-211).
// Hand mode, the welcome page, the Teacher area and the Lab Book journal are on by default since
// P8-331: the default build has their chunks, but none of them may be in the first-load set
// (index.html), so start-up stays the same size. The flag-off build also turns these off and
// must have none of the Hand, welcome or Teacher area chunks (the router's raw compares drop
// them). The full-screen camera has no chunk of its own (inline branches).
//   npm run build && npm run check:flags
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = fileURLToPath(new URL('../apps/web/', import.meta.url))
const SANDBOX_CHUNKS = /^(SandboxPage|SandboxStartPage)-.*\.js$/
// Hand mode (P8-174), on by default since P8-331.
const HAND_CHUNKS = /^(HandLayer|handRuntime|hand-tracking)-.*\.js$/

// Raw compares in the router: a build with their flags off has none of these at all.
const DROPPED_CHUNKS = /^(WelcomePage|TeacherArea)-.*\.js$/
// Lazy: never in what the first page load fetches.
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
if (!hand.length) fail('the default build has no Hand mode chunks')
// The e2e detections stand-in (P8-211) exists only in builds with VITE_E2E_DETECTIONS=true.
const fixture = chunks(join(web, 'dist')).filter(
  (f) =>
    f.endsWith('.js') &&
    readFileSync(join(web, 'dist', 'assets', f), 'utf8').includes('__sinagDetections'),
)
if (fixture.length) fail(`the default build has the e2e detections stand-in: ${fixture.join(', ')}`)

const built = chunks(join(web, 'dist')).filter((f) => DROPPED_CHUNKS.test(f))
if (built.length < 2)
  fail(`the default build lacks the welcome or Teacher area chunks (found: ${built})`)
const html = readFileSync(join(web, 'dist', 'index.html'), 'utf8')
const firstLoad = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)].map((m) => m[1])
if (!firstLoad.length) fail('found no scripts in dist/index.html')
const early = firstLoad.filter((f) => NOT_FIRST_LOAD.test(f))
if (early.length) fail(`the first page load fetches lazy flag code: ${early.join(', ')}`)

const off = join(web, 'dist-flag-off')
// The build with the flags off: sandbox (on by default since P8-114) and the P8-331 ones.
const OFF_FLAGS = {
  VITE_FEATURE_SANDBOX: 'false',
  VITE_FEATURE_HAND_TRACKING: 'false',
  VITE_FEATURE_WELCOME: 'false',
  VITE_FEATURE_TEACHER_AREA: 'false',
}
try {
  execSync(`npx vite build --outDir dist-flag-off --emptyOutDir --logLevel warn`, {
    cwd: web,
    stdio: 'inherit',
    env: { ...process.env, ...OFF_FLAGS },
  })
  const left = chunks(off).filter((f) => SANDBOX_CHUNKS.test(f))
  if (left.length) fail(`VITE_FEATURE_SANDBOX=false still builds ${left.join(', ')}`)
  const kept = chunks(off).filter((f) => HAND_CHUNKS.test(f) || DROPPED_CHUNKS.test(f))
  if (kept.length) fail(`a build with the flags off still has ${kept.join(', ')}`)
} finally {
  rmSync(off, { recursive: true, force: true })
}
console.log(
  `check-flag-build: default build has ${defaults.join(', ')}, Hand mode, welcome and Teacher area chunks and no e2e detections stand-in; none of ${firstLoad.length} first-load scripts is lazy flag code; with the flags off there are no sandbox, Hand, welcome or Teacher area chunks.`,
)
