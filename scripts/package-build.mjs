#!/usr/bin/env node
// Packages the production web build for the hackathon submission (P9-03):
//   npm run build && npm run package            -> release/SinagLab.zip
//   TEAM_NAME=Code99 npm run package             -> release/Code99.zip
// The zip holds apps/web/dist (open index.html through any static server, e.g.
// `npx serve dist`) plus a short README. No dependencies: a minimal ZIP writer
// (stored + deflate, CRC-32) is below.
import { deflateRawSync } from 'node:zlib'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'apps/web/dist')
const team = (process.env.TEAM_NAME || 'SinagLab').replace(/[^A-Za-z0-9_-]/g, '')
const outDir = join(root, 'release')
const out = join(outDir, `${team}.zip`)

if (!existsSync(join(dist, 'index.html'))) {
  console.error('✖ apps/web/dist is missing: run `npm run build` first')
  process.exit(1)
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

const readme = `Sinag Lab: production web build (${new Date().toISOString().slice(0, 10)})

Run it:
  1. Unzip this folder.
  2. In the unzipped folder run:  npx serve -s dist   (or any static web server)
  3. Open the address it prints in Chrome or Edge.
The camera, WebXR and offline install need https or localhost.

Source code and full documentation: see the repository README.
`

const entries = [
  { name: 'README.txt', data: Buffer.from(readme) },
  ...walk(dist).map((p) => ({
    name: 'dist/' + relative(dist, p).split('\\').join('/'),
    data: readFileSync(p),
  })),
]

const local = []
const central = []
let offset = 0
for (const { name, data } of entries) {
  const nameBuf = Buffer.from(name, 'utf8')
  const deflated = deflateRawSync(data, { level: 9 })
  const useDeflate = deflated.length < data.length
  const body = useDeflate ? deflated : data
  const crc = crc32(data)
  const header = Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50, 0)
  header.writeUInt16LE(20, 4) // version needed
  header.writeUInt16LE(0x0800, 6) // UTF-8 names
  header.writeUInt16LE(useDeflate ? 8 : 0, 8)
  header.writeUInt32LE(0, 10) // time/date (zero)
  header.writeUInt32LE(crc, 14)
  header.writeUInt32LE(body.length, 18)
  header.writeUInt32LE(data.length, 22)
  header.writeUInt16LE(nameBuf.length, 26)
  header.writeUInt16LE(0, 28)
  local.push(header, nameBuf, body)
  const cd = Buffer.alloc(46)
  cd.writeUInt32LE(0x02014b50, 0)
  cd.writeUInt16LE(20, 4)
  cd.writeUInt16LE(20, 6)
  cd.writeUInt16LE(0x0800, 8)
  cd.writeUInt16LE(useDeflate ? 8 : 0, 10)
  cd.writeUInt32LE(0, 12)
  cd.writeUInt32LE(crc, 16)
  cd.writeUInt32LE(body.length, 20)
  cd.writeUInt32LE(data.length, 24)
  cd.writeUInt16LE(nameBuf.length, 28)
  cd.writeUInt32LE(offset, 42)
  central.push(cd, nameBuf)
  offset += header.length + nameBuf.length + body.length
}
const centralBuf = Buffer.concat(central)
const end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50, 0)
end.writeUInt16LE(entries.length, 8)
end.writeUInt16LE(entries.length, 10)
end.writeUInt32LE(centralBuf.length, 12)
end.writeUInt32LE(offset, 16)

mkdirSync(outDir, { recursive: true })
writeFileSync(out, Buffer.concat([...local, centralBuf, end]))
const mb = (statSync(out).size / 1024 / 1024).toFixed(1)
console.log(`✔ ${relative(root, out)} (${entries.length} files, ${mb} MB)`)
