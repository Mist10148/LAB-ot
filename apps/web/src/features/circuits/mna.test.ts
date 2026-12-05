import {
  BULB_R,
  CELL_R,
  CELL_VOLTS,
  LED_R,
  LED_VF,
  goalMet,
  solve,
  solveLinear,
  bulbLayout,
  type Part,
} from './mna'

const cell = (id: string, a: number, b: number): Part => ({ id, kind: 'cell', a, b })
const bulb = (id: string, a: number, b: number): Part => ({ id, kind: 'bulb', a, b })
const wire = (id: string, a: number, b: number): Part => ({ id, kind: 'wire', a, b })
const sw = (id: string, a: number, b: number, closed: boolean): Part => ({
  id,
  kind: 'switch',
  a,
  b,
  closed,
})

describe('solveLinear', () => {
  it('solves a small system', () => {
    const x = solveLinear(
      [
        [2, 1],
        [1, 3],
      ],
      [5, 10],
    )
    expect(x[0]).toBeCloseTo(1)
    expect(x[1]).toBeCloseTo(3)
  })
})

describe('DC solver (hand-computed cases)', () => {
  it('one cell, one bulb: I = V / (R + r)', () => {
    const s = solve(2, [cell('c', 0, 1), bulb('b', 1, 0)])
    expect(s.amps.b).toBeCloseTo(CELL_VOLTS / (BULB_R + CELL_R), 3)
    expect(s.bulbs[0].brightness).toBeCloseTo(1, 2)
    expect(s.short).toBe(false)
  })

  it('two bulbs in series share the current and are dimmer', () => {
    const s = solve(3, [cell('c', 0, 1), bulb('b1', 1, 2), bulb('b2', 2, 0)])
    const I = CELL_VOLTS / (2 * BULB_R + CELL_R)
    expect(s.amps.b1).toBeCloseTo(I, 3)
    expect(s.amps.b2).toBeCloseTo(I, 3)
    expect(s.bulbs[0].brightness).toBeLessThan(0.3)
    expect(s.bulbs.every((b) => b.lit)).toBe(true)
  })

  it('two bulbs in parallel each stay nearly as bright as one', () => {
    const s = solve(2, [cell('c', 0, 1), bulb('b1', 1, 0), bulb('b2', 1, 0)])
    const total = CELL_VOLTS / (BULB_R / 2 + CELL_R)
    expect(s.amps.c).toBeCloseTo(total, 3)
    expect(s.amps.b1).toBeCloseTo(total / 2, 3)
    expect(s.bulbs[0].brightness).toBeGreaterThan(0.8)
  })

  it('two cells in series double the voltage', () => {
    const s = solve(3, [cell('c1', 0, 1), cell('c2', 1, 2), bulb('b', 2, 0)])
    expect(s.amps.b).toBeCloseTo((2 * CELL_VOLTS) / (BULB_R + 2 * CELL_R), 3)
  })

  it('an open switch stops the current; a closed one lets it flow', () => {
    const open = solve(3, [cell('c', 0, 1), sw('s', 1, 2, false), bulb('b', 2, 0)])
    expect(open.flowing).toBe(false)
    expect(open.bulbs[0].lit).toBe(false)
    const closed = solve(3, [cell('c', 0, 1), sw('s', 1, 2, true), bulb('b', 2, 0)])
    expect(closed.bulbs[0].lit).toBe(true)
  })

  it('a wire across the cell is a short: huge current, the bulb goes dark', () => {
    const s = solve(2, [cell('c', 0, 1), bulb('b', 1, 0), wire('w', 1, 0)])
    expect(s.short).toBe(true)
    expect(Math.abs(s.amps.c)).toBeCloseTo(CELL_VOLTS / CELL_R, 0)
    expect(s.bulbs[0].lit).toBe(false)
  })

  it('loose parts and floating nodes never break the solver', () => {
    const s = solve(5, [bulb('b', 3, 4), wire('w', 2, 3)])
    expect(s.flowing).toBe(false)
    expect(Number.isFinite(s.bulbs[0].amps)).toBe(true)
  })
})

describe('lesson goals', () => {
  it('closed: a lit bulb and no short', () => {
    expect(goalMet('closed', 2, [cell('c', 0, 1), bulb('b', 1, 0)])).toBe(true)
    expect(goalMet('closed', 2, [cell('c', 0, 1), bulb('b', 1, 0), wire('w', 1, 0)])).toBe(false)
  })

  it('open: a working loop with its switch open', () => {
    const loop = (closed: boolean) => [cell('c', 0, 1), sw('s', 1, 2, closed), bulb('b', 2, 0)]
    expect(goalMet('open', 3, loop(false))).toBe(true)
    expect(goalMet('open', 3, loop(true))).toBe(false)
    // An open switch in a loop with no bulb does not count.
    expect(goalMet('open', 3, [cell('c', 0, 1), sw('s', 1, 2, false), wire('w', 2, 0)])).toBe(false)
  })

  it('test: a coin or plastic placed in the loop', () => {
    const coin: Part = { id: 't', kind: 'coin', a: 1, b: 2 }
    const plastic: Part = { id: 't', kind: 'plastic', a: 1, b: 2 }
    expect(goalMet('test', 3, [cell('c', 0, 1), coin, bulb('b', 2, 0)])).toBe(true)
    expect(goalMet('test', 3, [cell('c', 0, 1), plastic, bulb('b', 2, 0)])).toBe(true)
    // Beside the loop, not in it.
    expect(goalMet('test', 4, [cell('c', 0, 1), bulb('b', 1, 0), { ...coin, a: 2, b: 3 }])).toBe(
      false,
    )
  })

  it('series and parallel are told apart by how the bulbs connect', () => {
    const series = [cell('c', 0, 1), bulb('b1', 1, 2), wire('w', 2, 3), bulb('b2', 3, 0)]
    const parallel = [
      cell('c', 0, 1),
      bulb('b1', 1, 0),
      wire('w1', 1, 2),
      wire('w2', 0, 3),
      bulb('b2', 2, 3),
    ]
    expect(bulbLayout(4, series)).toBe('series')
    expect(bulbLayout(4, parallel)).toBe('parallel')
    expect(goalMet('series', 4, series)).toBe(true)
    expect(goalMet('parallel', 4, series)).toBe(false)
    expect(goalMet('parallel', 4, parallel)).toBe(true)
  })
})

describe('LED (P7-06)', () => {
  const led = (id: string, anode: number, cathode: number): Part => ({
    id,
    kind: 'led',
    a: anode,
    b: cathode,
  })

  it('stays dark on one AA cell (1.5 V is below its 1.8 V forward voltage)', () => {
    const s = solve(2, [cell('c', 0, 1), led('l', 1, 0)])
    expect(s.leds[0]).toMatchObject({ lit: false, amps: 0, reversed: false })
    expect(s.flowing).toBe(false)
  })

  it('glows on two cells in series: I = (3 - 1.8) / (20 + 2 × 0.5)', () => {
    const s = solve(3, [cell('c1', 0, 1), cell('c2', 1, 2), led('l', 2, 0)])
    expect(s.leds[0].amps).toBeCloseTo((2 * CELL_VOLTS - LED_VF) / (LED_R + 2 * CELL_R), 4)
    expect(s.leds[0].lit).toBe(true)
    // No resistor: a real LED would burn out.
    expect(s.leds[0].overdriven).toBe(true)
  })

  it('a bulb in series limits the current', () => {
    const s = solve(4, [cell('c1', 0, 1), cell('c2', 1, 2), led('l', 2, 3), bulb('b', 3, 0)])
    const i = (2 * CELL_VOLTS - LED_VF) / (LED_R + BULB_R + 2 * CELL_R)
    expect(s.leds[0].amps).toBeCloseTo(i, 4)
    expect(s.amps.b).toBeCloseTo(i, 4)
    // Less than without the bulb (about 57 mA).
    expect(s.leds[0].amps).toBeLessThan((2 * CELL_VOLTS - LED_VF) / (LED_R + 2 * CELL_R))
  })

  it('passes no current when connected backwards, and says so', () => {
    const s = solve(3, [cell('c1', 0, 1), cell('c2', 1, 2), led('l', 0, 2)])
    expect(s.leds[0]).toMatchObject({ lit: false, amps: 0, reversed: true })
    expect(s.flowing).toBe(false)
  })

  it('a glowing LED closes the loop for the "closed" goal', () => {
    const parts = [cell('c1', 0, 1), cell('c2', 1, 2), led('l', 2, 0)]
    expect(goalMet('closed', 3, parts)).toBe(true)
    expect(goalMet('closed', 3, [cell('c1', 0, 1), led('l', 1, 0)])).toBe(false)
  })

  it('needs more voltage only when the LED is what keeps the loop open (B-113)', () => {
    // One cell, closed loop: the LED itself is the problem.
    expect(solve(2, [cell('c', 0, 1), led('l', 1, 0)]).leds[0].needsMore).toBe(true)
    // Two cells but an open switch: the loop is open, not short of voltage.
    const open = solve(4, [
      cell('c1', 0, 1),
      cell('c2', 1, 2),
      led('l', 2, 3),
      sw('s', 3, 0, false),
    ])
    expect(open.leds[0]).toMatchObject({ lit: false, needsMore: false })
    // Lit and backwards LEDs never ask for more.
    expect(solve(3, [cell('c1', 0, 1), cell('c2', 1, 2), led('l', 2, 0)]).leds[0].needsMore).toBe(
      false,
    )
    expect(solve(3, [cell('c1', 0, 1), cell('c2', 1, 2), led('l', 0, 2)]).leds[0].needsMore).toBe(
      false,
    )
  })

  it('counts an LED for the "open" goal (B-113)', () => {
    const parts = [cell('c1', 0, 1), cell('c2', 1, 2), led('l', 2, 3), sw('s', 3, 0, false)]
    expect(goalMet('open', 4, parts)).toBe(true)
  })
})
