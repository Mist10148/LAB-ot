/**
 * A small DC circuit solver (modified nodal analysis) for the simple-circuits lesson
 * (docs/modules/simple-circuits.md §6.1). Models are deliberately simple:
 *   cell    1.5 V ideal source with 0.5 Ω internal resistance (an AA cell)
 *   bulb    10 Ω resistor (a flashlight bulb); brightness ∝ power
 *   wire    tiny resistance (numerical stability)
 *   switch  a wire when closed, removed when open
 *   coin    conductor (a wire) · plastic: insulator (removed)
 *   led     a red LED as a piecewise-linear diode (P7-06): from anode `a` to cathode `b`
 *           it conducts once the voltage passes 1.8 V (then 1.8 V + 20 Ω); backwards or
 *           below 1.8 V it is open. One AA cell (1.5 V) is not enough; two in series are.
 * Every node has a tiny conductance to ground, so loose parts never make the matrix
 * singular: they simply carry no current.
 */

export type PartKind = 'wire' | 'cell' | 'bulb' | 'switch' | 'coin' | 'plastic' | 'led'

export interface Part {
  id: string
  kind: PartKind
  /** Node ids. For a cell, `b` is the + terminal; for an LED, `a` is the anode (+). */
  a: number
  b: number
  /** Switches only. */
  closed?: boolean
}

export const CELL_VOLTS = 1.5
export const CELL_R = 0.5
export const BULB_R = 10
export const WIRE_R = 0.01
const GMIN = 1e-9
/** A cell pushing more than this is shorted (an AA into a bulb gives about 0.14 A). */
export const SHORT_AMPS = 1
/** One AA cell into one bulb: the "normal" brightness. */
const NOMINAL_W = (CELL_VOLTS / (BULB_R + CELL_R)) ** 2 * BULB_R
/** Brightness (relative to one cell + one bulb) needed to see a glow. */
export const LIT_AT = 0.05
/** Red LED: forward voltage, on-resistance, and the current at which it visibly glows. */
export const LED_VF = 1.8
export const LED_R = 20
export const LED_LIT_AMPS = 0.002
/** Above this an unprotected LED would burn out in real life (no series resistor). */
export const LED_MAX_AMPS = 0.03

export interface BulbState {
  id: string
  amps: number
  /** 1 = one cell into one bulb. Two bulbs in series are about 0.27 each. */
  brightness: number
  lit: boolean
}

export interface LedState {
  id: string
  /** Forward current, anode to cathode (A); 0 when off. */
  amps: number
  lit: boolean
  /** Connected backwards with a source trying to push current through it. */
  reversed: boolean
  /** More current than a real LED takes without a resistor. */
  overdriven: boolean
  /**
   * Off, the right way round, in a loop that is otherwise closed: the cells can't push
   * past the LED's 1.8 V. False when the loop is open somewhere else (B-113).
   */
  needsMore: boolean
}

export interface Solution {
  /** Current through each conducting part, a → b (A). */
  amps: Record<string, number>
  bulbs: BulbState[]
  leds: LedState[]
  /** A cell carries a dangerous current (current skips the load). */
  short: boolean
  /** Any current flows at all. */
  flowing: boolean
}

const conducts = (p: Part) =>
  p.kind === 'wire' ||
  p.kind === 'coin' ||
  p.kind === 'cell' ||
  p.kind === 'bulb' ||
  p.kind === 'led' ||
  (p.kind === 'switch' && !!p.closed)

const resistance = (p: Part) => (p.kind === 'bulb' ? BULB_R : p.kind === 'led' ? LED_R : WIRE_R)

/** Solve A·x = z by Gaussian elimination with partial pivoting. */
export function solveLinear(A: number[][], z: number[]): number[] {
  const n = z.length
  const M = A.map((row, i) => [...row, z[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-15) continue
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  return M.map((row, i) => (Math.abs(row[i]) < 1e-15 ? 0 : row[n] / row[i]))
}

/**
 * Solve the circuit. Node 0 is ground; `nodes` is the number of nodes. Each cell gets
 * an internal node so its internal resistance is a resistor in series with the source.
 */
export function solve(nodes: number, parts: readonly Part[]): Solution {
  const leds = parts.filter((p) => p.kind === 'led')
  // Each LED is on or off; start with all on, then flip the ones whose state disagrees
  // with the solution until it is consistent (a few rounds at most for this board).
  let on = new Set(leds.map((l) => l.id))
  let result = solveWith(nodes, parts, on)
  for (let round = 0; round < 2 * leds.length + 2; round++) {
    const next = new Set<string>()
    for (const l of leds) {
      const forward = result.v(l.a) - result.v(l.b)
      if (on.has(l.id) ? (result.amps[l.id] ?? 0) > 0 : forward > LED_VF) next.add(l.id)
    }
    if (next.size === on.size && [...next].every((id) => on.has(id))) break
    on = next
    result = solveWith(nodes, parts, on)
  }
  const { amps, v } = result
  const cells = parts.filter((p) => p.kind === 'cell')
  const bulbs = parts
    .filter((p) => conducts(p) && p.kind === 'bulb')
    .map((p) => {
      const brightness = (amps[p.id] ** 2 * BULB_R) / NOMINAL_W
      return { id: p.id, amps: amps[p.id], brightness, lit: brightness >= LIT_AT }
    })
  const ledStates = leds.map((l) => {
    const a = on.has(l.id) ? Math.max(0, amps[l.id] ?? 0) : 0
    const lit = a >= LED_LIT_AMPS
    const reversed = v(l.b) - v(l.a) > 0.5
    // Would current flow if this LED were a plain wire? Only then is it the LED itself
    // that stops the loop.
    let needsMore = false
    if (!lit && !reversed) {
      const wired = parts.map((p) => (p === l ? { ...p, kind: 'wire' as const } : p))
      const loop = solveWith(nodes, wired, on)
      needsMore = (loop.amps[l.id] ?? 0) > 1e-4
    }
    return { id: l.id, amps: a, lit, reversed, overdriven: a > LED_MAX_AMPS, needsMore }
  })
  return {
    amps,
    bulbs,
    leds: ledStates,
    short: cells.some((c) => Math.abs(amps[c.id] ?? 0) > SHORT_AMPS),
    flowing: Object.values(amps).some((x) => Math.abs(x) > 1e-4),
  }
}

/** One linear solve with each LED fixed on (1.8 V + 20 Ω) or off (open). */
function solveWith(nodes: number, parts: readonly Part[], ledsOn: ReadonlySet<string>) {
  const live = parts.filter((p) => conducts(p) && (p.kind !== 'led' || ledsOn.has(p.id)))
  const cells = live.filter((p) => p.kind === 'cell')
  // Cell i: source from a to internal node (nodes + i), internal resistor to b.
  const N = nodes + cells.length
  const size = N - 1 + cells.length
  const A = Array.from({ length: size }, () => new Array<number>(size).fill(0))
  const z = new Array<number>(size).fill(0)
  const idx = (node: number) => node - 1 // ground (0) has no row

  const stamp = (a: number, b: number, g: number) => {
    if (a) A[idx(a)][idx(a)] += g
    if (b) A[idx(b)][idx(b)] += g
    if (a && b) {
      A[idx(a)][idx(b)] -= g
      A[idx(b)][idx(a)] -= g
    }
  }
  for (let n = 1; n < N; n++) A[idx(n)][idx(n)] += GMIN
  for (const p of live) if (p.kind !== 'cell') stamp(p.a, p.b, 1 / resistance(p))
  // An on LED is a 1.8 V drop in series with 20 Ω: its Norton equivalent adds a constant
  // current g·VF that flows from anode to cathode.
  for (const p of live)
    if (p.kind === 'led') {
      const iv = LED_VF / LED_R
      if (p.a) z[idx(p.a)] += iv
      if (p.b) z[idx(p.b)] -= iv
    }
  cells.forEach((p, i) => {
    const mid = nodes + i
    stamp(mid, p.b, 1 / CELL_R)
    // Source: V(mid) - V(a) = CELL_VOLTS, current unknown in row k.
    const k = N - 1 + i
    if (mid) {
      A[idx(mid)][k] += 1
      A[k][idx(mid)] += 1
    }
    if (p.a) {
      A[idx(p.a)][k] -= 1
      A[k][idx(p.a)] -= 1
    }
    z[k] = CELL_VOLTS
  })

  const x = solveLinear(A, z)
  const v = (node: number) => (node ? x[idx(node)] : 0)
  const amps: Record<string, number> = {}
  for (const p of live) {
    if (p.kind === 'cell') {
      const i = cells.indexOf(p)
      // Current through the internal resistor, from + terminal side: mid → b.
      amps[p.id] = (v(nodes + i) - v(p.b)) / CELL_R
    } else if (p.kind === 'led') amps[p.id] = (v(p.a) - v(p.b) - LED_VF) / LED_R
    else amps[p.id] = (v(p.a) - v(p.b)) / resistance(p)
  }
  return { amps, v }
}

/** Groups of nodes joined by zero-ohm parts (wires, closed switches, coins). */
function nets(nodes: number, parts: readonly Part[]): number[] {
  const parent = Array.from({ length: nodes }, (_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  for (const p of parts)
    if (conducts(p) && p.kind !== 'cell' && p.kind !== 'bulb' && p.kind !== 'led')
      parent[find(p.a)] = find(p.b)
  return parent.map((_, i) => find(i))
}

export type CircuitGoal = 'closed' | 'open' | 'test' | 'series' | 'parallel'

/** How two lit bulbs are connected: both ends on the same nets = parallel. */
export function bulbLayout(nodes: number, parts: readonly Part[]): 'series' | 'parallel' | null {
  const net = nets(nodes, parts)
  const bulbs = parts.filter((p) => p.kind === 'bulb')
  if (bulbs.length < 2) return null
  const [x, y] = bulbs
  const ex = [net[x.a], net[x.b]].sort().join()
  const ey = [net[y.a], net[y.b]].sort().join()
  if (ex === ey) return 'parallel'
  const shared = [net[x.a], net[x.b]].filter((n) => n === net[y.a] || n === net[y.b])
  if (shared.length !== 1) return null
  // Series: nothing else touches the net between them.
  const mid = shared[0]
  const others = parts.filter(
    (p) =>
      p !== x &&
      p !== y &&
      conducts(p) &&
      (p.kind === 'cell' || p.kind === 'bulb') &&
      (net[p.a] === mid || net[p.b] === mid),
  )
  return others.length ? null : 'series'
}

/** Is the step's goal met by this circuit? */
export function goalMet(goal: CircuitGoal, nodes: number, parts: readonly Part[]): boolean {
  const s = solve(nodes, parts)
  const lit = s.bulbs.filter((b) => b.lit)
  const hasCell = parts.some((p) => p.kind === 'cell')
  switch (goal) {
    case 'closed':
      // A glowing bulb or LED both show a closed loop.
      return !s.short && (lit.length > 0 || s.leds.some((l) => l.lit))
    case 'open': {
      // A switch is open, nothing glows, and closing it would light a bulb or an LED.
      const open = parts.some((p) => p.kind === 'switch' && !p.closed)
      const closedAll = parts.map((p) => (p.kind === 'switch' ? { ...p, closed: true } : p))
      const s2 = solve(nodes, closedAll)
      const dark = lit.length === 0 && !s.leds.some((l) => l.lit)
      const wouldGlow = s2.bulbs.some((b) => b.lit) || s2.leds.some((l) => l.lit)
      return open && hasCell && dark && !s2.short && wouldGlow
    }
    case 'test': {
      // A test material sits in the loop: swapping it for a wire would light a bulb.
      const tests = parts.filter((p) => p.kind === 'coin' || p.kind === 'plastic')
      if (!tests.length || s.short) return false
      return tests.some((t) => {
        const swapped = parts.map((p) => (p === t ? { ...p, kind: 'wire' as const } : p))
        const without = parts.filter((p) => p !== t)
        const s2 = solve(nodes, swapped)
        const s3 = solve(nodes, without)
        return !s2.short && s2.bulbs.some((b) => b.lit) && !s3.bulbs.some((b) => b.lit)
      })
    }
    case 'series':
    case 'parallel':
      return !s.short && lit.length >= 2 && bulbLayout(nodes, parts) === goal
  }
}
