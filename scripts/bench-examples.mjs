#!/usr/bin/env node
// Writes the bench's example drawings (docs/BENCH-ART.md §11) from the item catalog:
//   npm run bench:examples
// Uses Vite's SSR loader so the app's TypeScript and path aliases work unchanged.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'docs/images/bench/examples')
const server = await createServer({
  root: join(root, 'apps/web'),
  configFile: join(root, 'apps/web/vite.config.ts'),
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
})
try {
  const { exampleSvgs } = await server.ssrLoadModule('/src/features/bench/examples.ts')
  mkdirSync(out, { recursive: true })
  for (const [name, svg] of Object.entries(exampleSvgs())) {
    writeFileSync(join(out, `${name}.svg`), svg)
    console.log(`✔ docs/images/bench/examples/${name}.svg`)
  }
} finally {
  await server.close()
}
