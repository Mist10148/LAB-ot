#!/usr/bin/env node
// Fails if the production build contains anything that looks like a server secret (P8-10).
// The Supabase anon key is public by design; a service-role key or an LLM API key is not.
//
//   npm run build && node scripts/check-secrets.mjs [dir=apps/web/dist]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const dir = resolve(process.argv[2] ?? 'apps/web/dist')
const TEXT = /\.(js|mjs|css|html|json|webmanifest|txt|map)$/

const PATTERNS = [
  { name: 'Anthropic API key', re: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: 'Google API key', re: /AIza[0-9A-Za-z_-]{35}/ },
  { name: 'OpenAI-style key', re: /\bsk-[A-Za-z0-9]{32,}\b/ },
  { name: 'private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'Supabase secret key', re: /sb_secret_[A-Za-z0-9_-]{20,}/ },
  { name: 'service-role env name', re: /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["'][^"']+/ },
]

/** JWTs whose payload says role=service_role. */
function serviceRoleJwts(text) {
  const hits = []
  for (const m of text.matchAll(
    /eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g,
  )) {
    try {
      const payload = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'))
      if (payload.role === 'service_role') hits.push('Supabase service-role JWT')
    } catch {
      /* not a JWT */
    }
  }
  return hits
}

function* files(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f)
    if (statSync(p).isDirectory()) yield* files(p)
    else if (TEXT.test(f)) yield p
  }
}

let found = 0
let scanned = 0
for (const file of files(dir)) {
  scanned++
  const text = readFileSync(file, 'utf8')
  const hits = [
    ...PATTERNS.filter((p) => p.re.test(text)).map((p) => p.name),
    ...serviceRoleJwts(text),
  ]
  for (const h of hits) {
    found++
    console.error(`✖ ${relative(process.cwd(), file)}: ${h}`)
  }
}

if (!scanned) {
  console.error(`✖ nothing to scan in ${dir} (run the build first)`)
  process.exit(1)
}
if (found) process.exit(1)
console.log(`✔ no secrets in ${scanned} build files`)
