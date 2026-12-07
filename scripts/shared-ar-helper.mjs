#!/usr/bin/env node
/** Local-only room relay. State and access tokens are deliberately never persisted. */
import { createServer } from 'node:http'
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { pathToFileURL } from 'node:url'

const token = () => randomBytes(24).toString('hex')
const same = (a, b) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  /^[a-f0-9]{48}$/.test(a) &&
  /^[a-f0-9]{48}$/.test(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b))
const MAX_BODY = 4096
const ROOM_TTL = 30_000
const MEMBER_TTL = 20_000
const LIMIT = 5
const localPeer = (address = '') => {
  const ip = address.replace(/^::ffff:/, '')
  if (ip === '::1') return true
  const parts = ip.split('.').map(Number)
  return (
    parts.length === 4 &&
    parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
    (parts[0] === 10 ||
      parts[0] === 127 ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 169 && parts[1] === 254))
  )
}

export function createHelper({ origins = [] } = {}) {
  const rooms = new Map()
  const attempts = new Map()
  const clean = () => {
    const now = Date.now()
    for (const [address, count] of attempts) if (now - count.at > 60_000) attempts.delete(address)
    for (const [code, room] of rooms) {
      if (now - room.hostSeen > ROOM_TTL) {
        rooms.delete(code)
        continue
      }
      for (const [id, member] of room.members) {
        if (id !== room.host && now - member.seen > MEMBER_TTL) {
          room.members.delete(id)
          room.version++
          if (room.controller === id) {
            room.controller = room.host
            room.epoch++
            room.moveSeq = 0
          }
        }
      }
    }
  }
  const server = createServer((req, res) => {
    if (!localPeer(req.socket.remoteAddress)) {
      res.writeHead(403).end()
      return
    }
    const origin = req.headers.origin
    const allowed =
      origin &&
      (origins.includes(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (!allowed) {
      res.writeHead(403).end()
      return
    }
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Allow-Private-Network', 'true')
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end()
      return
    }
    if (req.method !== 'POST') {
      res.writeHead(405).end()
      return
    }
    let input = ''
    req.on('data', (chunk) => {
      input += chunk
      if (input.length > MAX_BODY) req.destroy()
    })
    req.on('end', () => {
      clean()
      let body
      try {
        body = JSON.parse(input)
      } catch {
        res.writeHead(400).end()
        return
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.writeHead(400).end()
        return
      }
      const reply = (status, data) => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }
      if (req.url === '/create') {
        if (rooms.size >= 64) return reply(503, { error: 'full' })
        let code
        do {
          code = String(randomInt(100000, 1000000))
        } while (rooms.has(code))
        const id = token(),
          secret = token(),
          now = Date.now()
        const room = {
          host: id,
          hostSeen: now,
          members: new Map([[id, { secret, name: 'Host', approved: true, seen: now }]]),
          controller: id,
          epoch: 1,
          version: 1,
          // Cup A's printed circle on the red-cabbage A4 mat, relative to its center.
          x: -114.3,
          z: 15.75,
          placement: { x: 0, z: 0, yaw: 0, scale: 1 },
          actions: new Set(),
          moveSeq: 0,
        }
        rooms.set(code, room)
        return reply(200, { code, id, secret })
      }
      if (req.url === '/join') {
        const remote = req.socket.remoteAddress ?? ''
        const count = attempts.get(remote) ?? { at: Date.now(), n: 0 }
        if (Date.now() - count.at > 60_000) {
          count.at = Date.now()
          count.n = 0
        }
        attempts.set(remote, count)
        if (++count.n > 30) return reply(429, { error: 'full' })
      }
      const room = rooms.get(body.code)
      if (!room) return reply(404, { error: 'unavailable' })
      if (req.url === '/join') {
        if (room.members.size >= LIMIT) return reply(429, { error: 'full' })
        const id = token(),
          secret = token()
        const name = typeof body.name === 'string' ? body.name.trim().slice(0, 24) : ''
        room.members.set(id, { secret, name: name || 'Guest', approved: false, seen: Date.now() })
        room.version++
        return reply(200, { code: body.code, id, secret })
      }
      const member = room.members.get(body.id)
      if (!member || !same(member.secret, body.secret)) return reply(403, { error: 'denied' })
      member.seen = Date.now()
      const isHost = body.id === room.host
      if (isHost) room.hostSeen = Date.now()
      if (req.url === '/leave') {
        if (isHost) rooms.delete(body.code)
        else {
          room.members.delete(body.id)
          if (room.controller === body.id) {
            room.controller = room.host
            room.epoch++
            room.moveSeq = 0
          }
          room.version++
        }
        return reply(200, { ok: true })
      }
      if (req.url === '/admit' && isHost) {
        const guest = room.members.get(body.target)
        if (!guest) return reply(400, { error: 'unavailable' })
        guest.approved = true
        room.version++
      } else if (req.url === '/turn' && isHost) {
        const target = room.members.get(body.target)
        if (!target?.approved) return reply(400, { error: 'denied' })
        room.controller = body.target
        room.epoch++
        room.moveSeq = 0
        room.version++
      } else if (req.url === '/place' && isHost) {
        const p = body.placement
        if (
          !p ||
          !Number.isFinite(p.x) ||
          !Number.isFinite(p.z) ||
          !Number.isFinite(p.yaw) ||
          !Number.isFinite(p.scale) ||
          Math.abs(p.x) > 50 ||
          Math.abs(p.z) > 30 ||
          Math.abs(p.yaw) > Math.PI ||
          p.scale < 0.75 ||
          p.scale > 1.25
        )
          return reply(400, { error: 'invalid' })
        room.placement = { x: p.x, z: p.z, yaw: p.yaw, scale: p.scale }
        room.version++
      } else if (req.url === '/move') {
        if (!member.approved || room.controller !== body.id || body.epoch !== room.epoch)
          return reply(403, { error: 'turn' })
        if (
          typeof body.action !== 'string' ||
          body.action.length > 80 ||
          !Number.isSafeInteger(body.seq) ||
          body.seq < 1 ||
          !Number.isFinite(body.x) ||
          !Number.isFinite(body.z) ||
          Math.abs(body.x) > 125 ||
          Math.abs(body.z) > 80
        )
          return reply(400, { error: 'invalid' })
        if (!room.actions.has(body.action) && body.seq > room.moveSeq) {
          room.actions.add(body.action)
          if (room.actions.size > 512) room.actions.delete(room.actions.values().next().value)
          room.moveSeq = body.seq
          room.x = body.x
          room.z = body.z
          room.version++
        }
      } else if (req.url !== '/poll') return reply(403, { error: 'denied' })
      if (!member.approved) {
        return reply(200, {
          approved: false,
          host: '',
          controller: '',
          epoch: 0,
          version: room.version,
          x: 0,
          z: 0,
          placement: { x: 0, z: 0, yaw: 0, scale: 1 },
          members: [],
        })
      }
      const members = [...room.members].map(([id, m]) => ({
        id,
        name: m.name,
        approved: m.approved,
      }))
      return reply(200, {
        approved: member.approved,
        host: room.host,
        controller: room.controller,
        epoch: room.epoch,
        version: room.version,
        x: room.x,
        z: room.z,
        placement: room.placement,
        members,
      })
    })
  })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.SHARED_AR_PORT || 43871)
  const origins = (process.env.SHARED_AR_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  createHelper({ origins }).listen(port, '0.0.0.0', () => {
    const addresses = Object.values(networkInterfaces())
      .flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal)
      .map((i) => `http://${i.address}:${port}`)
    console.log(`Shared AR helper: ${addresses.join(', ')}`)
    console.log(
      'Allowed app origins:',
      origins.join(', ') || '(localhost only; set SHARED_AR_ORIGINS)',
    )
  })
}
