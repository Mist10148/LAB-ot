import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHelper } from './shared-ar-helper.mjs'

test('host approval, turn generations, ordering, reconnect and host exit', async (t) => {
  const server = createHelper({ origins: ['https://lab.example'] })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const post = async (path, data, origin = 'https://lab.example') => {
    const response = await fetch(`${base}/${path}`, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'text/plain' },
      body: JSON.stringify(data),
    })
    return {
      status: response.status,
      body:
        response.status === 403 && origin !== 'https://lab.example' ? {} : await response.json(),
    }
  }
  const host = (await post('create', {})).body
  const guest = (await post('join', { code: host.code, name: 'Student' })).body
  const auth = (who, more = {}) => ({ code: host.code, id: who.id, secret: who.secret, ...more })
  const pending = (await post('poll', auth(guest))).body
  assert.equal(pending.approved, false)
  assert.equal(pending.x, 0)
  assert.deepEqual(pending.members, [])
  assert.equal(
    (await post('move', auth(guest, { epoch: 1, seq: 1, action: 'early', x: 1, z: 2 }))).status,
    403,
  )
  assert.equal((await post('turn', auth(guest, { target: guest.id }))).status, 403)
  assert.equal(
    (await post('place', auth(guest, { placement: { x: 1, z: 2, yaw: 0, scale: 1 } }))).status,
    403,
  )
  assert.equal((await post('poll', auth(guest, { secret: '€'.repeat(48) }))).status, 403)
  assert.equal(
    (await post('place', auth(host, { placement: { x: 0, z: 0, yaw: 0, scale: 99 } }))).status,
    400,
  )
  await post('place', auth(host, { placement: { x: 10, z: -5, yaw: 0.2, scale: 0.9 } }))
  await post('admit', auth(host, { target: guest.id }))
  const turn = (await post('turn', auth(host, { target: guest.id }))).body
  assert.equal(turn.epoch, 2)
  const move = auth(guest, { epoch: turn.epoch, seq: 2, action: 'a', x: 30, z: -10 })
  assert.equal((await post('move', move)).body.x, 30)
  assert.equal((await post('move', { ...move, x: 40 })).body.x, 30)
  assert.equal((await post('move', { ...move, seq: 1, action: 'older', x: 50 })).body.x, 30)
  assert.equal((await post('poll', auth(guest))).body.x, 30)
  const late = (await post('join', { code: host.code, name: 'Late guest' })).body
  await post('admit', auth(host, { target: late.id }))
  const latest = (await post('poll', auth(late))).body
  assert.equal(latest.x, 30)
  assert.deepEqual(latest.placement, { x: 10, z: -5, yaw: 0.2, scale: 0.9 })
  await post('turn', auth(host, { target: host.id }))
  assert.equal((await post('move', { ...move, seq: 3, action: 'stale' })).status, 403)
  assert.equal((await post('poll', auth(guest))).body.controller, host.id)
  assert.equal((await post('poll', auth(guest), 'https://evil.example')).status, 403)
  await post('leave', auth(host))
  assert.equal((await post('poll', auth(guest))).status, 404)
})
