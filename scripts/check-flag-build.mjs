// Sandbox mode is on by default (P8-114) and `VITE_FEATURE_SANDBOX=false` must still drop its
// pages from the build (B-168). Builds apps/web with the flag off into a temporary folder and
// checks that no sandbox chunk is in it, and that the default build (apps/web/dist, from
// `npm run build`) has them.
//   npm run build && npm run check:flags
import { execSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = fileURLToPath(new URL('../apps/web/', import.meta.url))
const SANDBOX_CHUNKS = /^(SandboxPage|SandboxStartPage)-.*\.js$/

const chunks = (dir) => (existsSync(dir) ? readdirSync(join(dir, 'assets')) : [])

const fail = (msg) => {
  console.error(`check-flag-build: ${msg}`)
  process.exit(1)
}

const defaults = chunks(join(web, 'dist')).filter((f) => SANDBOX_CHUNKS.test(f))
if (!existsSync(join(web, 'dist'))) fail('run `npm run build` first (apps/web/dist is missing)')
if (defaults.length < 2) fail(`the default build has no sandbox chunks (found: ${defaults})`)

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
  `check-flag-build: default build has ${defaults.join(', ')}; VITE_FEATURE_SANDBOX=false has none.`,
)
