#!/usr/bin/env node
// Runs the dev server over https on the LAN, so a phone or tablet on the same Wi-Fi can
// use the camera (browsers only open it on https or localhost). Makes a self-signed
// certificate once, with OpenSSL (Git for Windows ships it), for localhost and this
// computer's LAN addresses, kept in apps/web/.cert (gitignored, local only). Each device
// asks once to trust it: open the https link and choose "Advanced", then "Proceed".
//
//   npm run dev:https            https://<this computer's LAN address>:5190
//   npm run dev:https -- --new   make a new certificate (after the LAN address changed)
import { execFileSync, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/web')
const dir = resolve(web, '.cert')
const key = resolve(dir, 'key.pem')
const cert = resolve(dir, 'cert.pem')
const ips = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n && n.family === 'IPv4')
  .map((n) => n.address)

function openssl() {
  for (const bin of [
    'openssl',
    'C:/Program Files/Git/mingw64/bin/openssl.exe',
    'C:/Program Files/Git/usr/bin/openssl.exe',
  ]) {
    try {
      execFileSync(bin, ['version'], { stdio: 'ignore' })
      return bin
    } catch {
      /* try the next one */
    }
  }
  throw new Error('OpenSSL not found. Install Git for Windows, or put openssl on the PATH.')
}

const stale =
  existsSync(cert) && ips.some((ip) => !readFileSync(resolve(dir, 'ips.txt'), 'utf8').includes(ip))
if (process.argv.includes('--new') || !existsSync(key) || !existsSync(cert) || stale) {
  mkdirSync(dir, { recursive: true })
  const san = ['DNS:localhost', ...ips.map((ip) => `IP:${ip}`)].join(',')
  execFileSync(
    openssl(),
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-sha256',
      '-days',
      '825',
      '-keyout',
      key,
      '-out',
      cert,
      '-subj',
      '/CN=LAB-ot dev',
      '-addext',
      `subjectAltName=${san}`,
    ],
    { stdio: 'ignore' },
  )
  execFileSync(process.execPath, [
    '-e',
    `require('fs').writeFileSync(${JSON.stringify(resolve(dir, 'ips.txt'))}, ${JSON.stringify(ips.join('\n'))})`,
  ])
  console.log(`✔ made a dev certificate for localhost, ${ips.join(', ')}`)
}

const vite = spawn(
  process.execPath,
  [
    resolve(
      dirname(createRequire(resolve(web, 'package.json')).resolve('vite/package.json')),
      'bin/vite.js',
    ),
    '--host',
    '--port',
    '5190',
    ...process.argv.slice(2).filter((a) => a !== '--new'),
  ],
  {
    cwd: web,
    stdio: 'inherit',
    env: { ...process.env, DEV_HTTPS: '1' },
  },
)
vite.on('exit', (code) => process.exit(code ?? 0))
