import { describe, expect, it } from 'vitest'
import { HAND_POINTER_ID, PointerBridge } from './pointerBridge'

function setup() {
  const a = document.createElement('div')
  const b = document.createElement('div')
  document.body.append(a, b)
  const log: string[] = []
  for (const [name, el] of [
    ['a', a],
    ['b', b],
  ] as const)
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
      el.addEventListener(type, (e) => {
        const p = e as MouseEvent & { pointerId: number }
        log.push(`${name}:${type}@${p.clientX},${p.clientY}#${p.pointerId}`)
      })
  // `a` fills x < 100; `b` the rest.
  const bridge = new PointerBridge((x) => (x < 100 ? a : b))
  return { bridge, log }
}

describe('PointerBridge (P8-180)', () => {
  it('a pinch presses where the cursor is, then moves and lifts on that element', () => {
    const { bridge, log } = setup()
    bridge.apply([
      { type: 'carry', sourceId: 'bench', at: { x: 10, z: 20 } },
      { type: 'move', at: { x: 150, z: 25 } },
      { type: 'release' },
    ])
    expect(log).toEqual([
      `a:pointerdown@10,20#${HAND_POINTER_ID}`,
      `a:pointermove@150,25#${HAND_POINTER_ID}`,
      `a:pointerup@150,25#${HAND_POINTER_ID}`,
    ])
    expect(bridge.pressed).toBe(false)
  })
  it('a wrist tilt lifts right there; later moves and the release send nothing', () => {
    const { bridge, log } = setup()
    bridge.apply([
      { type: 'carry', sourceId: 'bench', at: { x: 10, z: 20 } },
      { type: 'move', at: { x: 160, z: 20 } },
      { type: 'tilt', deg: 60 },
      { type: 'move', at: { x: 170, z: 20 } },
      { type: 'release' },
    ])
    expect(log.map((l) => l.split('@')[0])).toEqual([
      'a:pointerdown',
      'a:pointermove',
      'a:pointerup',
    ])
  })
  it('a fist or lost hand cancels instead of lifting', () => {
    const { bridge, log } = setup()
    bridge.apply([{ type: 'carry', sourceId: 'bench', at: { x: 120, z: 5 } }, { type: 'cancel' }])
    expect(log.map((l) => l.split('@')[0])).toEqual(['b:pointerdown', 'b:pointercancel'])
  })
  it('moves with nothing pressed send nothing', () => {
    const { bridge, log } = setup()
    bridge.apply([{ type: 'move', at: { x: 1, z: 1 } }, { type: 'release' }, { type: 'cancel' }])
    expect(log).toEqual([])
  })
})
