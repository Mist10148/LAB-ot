#!/usr/bin/env node
// Packages the production web build for the hackathon submission (P9-03):
//   npm run build && npm run package            -> release/LAB-ot.zip
//   TEAM_NAME=Code99 npm run package             -> release/Code99.zip
//   APK=path/to/app.apk npm run package          -> also puts the Android APK in the zip
// The zip holds apps/web/dist, HOW-TO-RUN.txt (school PC steps) and a short README.
// No dependencies: a minimal ZIP writer (stored + deflate, CRC-32) is below.
import { deflateRawSync } from 'node:zlib'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'apps/web/dist')
const team = (process.env.TEAM_NAME || 'LAB-ot').replace(/[^A-Za-z0-9_-]/g, '')
const apk = process.env.APK ? resolve(process.env.APK) : null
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

if (apk && !existsSync(apk)) {
  console.error(`✖ APK not found: ${apk}`)
  process.exit(1)
}

const date = new Date().toISOString().slice(0, 10)
const readme = `LAB-ot: production web build (${date})

See HOW-TO-RUN.txt to start it on a school computer or phone.
Source code and full documentation: see the repository README.
`

const howTo = `HOW TO RUN LAB-ot (${date})
=================================

LAB-ot is a web app (a PWA). This zip holds the finished app in the "dist" folder${
  apk
    ? `
and the Android app (${team}.apk)`
    : ''
}. It works offline after the first visit.

A. ON A SCHOOL COMPUTER (Windows, macOS or Linux)
-------------------------------------------------
The app must be opened through a small local web server, not by double-clicking
index.html (browsers block camera and offline features on file:// pages).

Option 1, with Node.js 18 or newer (https://nodejs.org):
  1. Unzip this file.
  2. Open a terminal (Windows: PowerShell) in the unzipped folder.
  3. Run:   npx serve -s dist -l 8080
  4. Open   http://localhost:8080   in Chrome or Edge.

Option 2, with Python 3:
  1. Unzip this file.
  2. Open a terminal in the unzipped folder.
  3. Run:   python -m http.server 8080 --directory dist
  4. Open   http://localhost:8080   in Chrome or Edge, and start from the home page
     (Python's server does not send deep links like /lessons/... back to the app).

The camera, AR and "Install app" need http://localhost or https. On another
computer in the room, use the https address of a hosted copy instead.

B. ON A PHONE
-------------${
  apk
    ? `
Android: copy ${team}.apk to the phone, open it and allow installing from this
source. Or open a hosted https copy in Chrome and choose "Install app".`
    : `
Open a hosted https copy in Chrome (Android) or Safari (iPhone) and choose
"Install app" / "Add to Home Screen".`
}

C. TIPS FOR OLDER COMPUTERS AND PHONES
--------------------------------------
- Settings > Graphics > Quality: choose Low (the compatibility mode), or
  Bench view: 2D. LAB-ot also switches to the 2D bench by itself when 3D
  can't run.
- Without internet, lessons, the camera checks, the Experiment Finder and the
  offline hints all still work. The AI Lab Guide's online answers and class
  sync need a connection; results upload by themselves later.
- Use Chrome or Edge from 2023 or newer. Allow the camera when asked.

D. TEACHERS
-----------
The Teacher page has a demo dashboard that works offline. Live class
dashboards need the hosted version with Supabase configured (see the README).
`

const entries = [
  { name: 'README.txt', data: Buffer.from(readme) },
  { name: 'HOW-TO-RUN.txt', data: Buffer.from(howTo.replace(/\n/g, '\r\n')) },
  ...(apk ? [{ name: `${team}.apk`, data: readFileSync(apk) }] : []),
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
