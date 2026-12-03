/**
 * A small DC circuit solver (modified nodal analysis) for the simple-circuits lesson
 * (docs/modules/simple-circuits.md §6.1). Models are deliberately simple:
 *   cell    1.5 V ideal source with 0.5 Ω internal resistance (an AA cell)
 *   bulb    10 Ω resistor (a flashlight bulb); brightness ∝ power
 *   wire    tiny resistance (numerical stability)
 *   switch  a wire when closed, removed when open
 *   coin    conductor (a wire) · plastic: insulator (removed)
 * Every node has a tiny conductance to ground, so loose parts never make the matrix
 * singular: they simply carry no current.
 */

export type PartKind = 'wire' | 'cell' | 'bulb' | 'switch' | 'coin' | 'plastic'

export interface Part {
  id: string
  kind: PartKind
  /** Node ids. For a cell, `b` is the + terminal. */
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

export interface BulbState {
  id: string
  amps: number
  /** 1 = one cell into one bulb. Two bulbs in series are about 0.27 each. */
  brightness: number
  lit: boolean
}

export interface Solution {
  /** Current through each conducting part, a → b (A). */
  amps: Record<string, number>
  bulbs: BulbState[]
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
  (p.kind === 'switch' && !!p.closed)

const resistance = (p: Part) => (p.kind === 'bulb' ? BULB_R : WIRE_R)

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
  const live = parts.filter(conducts)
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
    } else amps[p.id] = (v(p.a) - v(p.b)) / resistance(p)
  }
  const bulbs = live
    .filter((p) => p.kind === 'bulb')
    .map((p) => {
      const brightness = (amps[p.id] ** 2 * BULB_R) / NOMINAL_W
      return { id: p.id, amps: amps[p.id], brightness, lit: brightness >= LIT_AT }
    })
  return {
    amps,
    bulbs,
    short: cells.some((c) => Math.abs(amps[c.id]) > SHORT_AMPS),
    flowing: Object.values(amps).some((a) => Math.abs(a) > 1e-4),
  }
}

/** Groups of nodes joined by zero-ohm parts (wires, closed switches, coins). */
function nets(nodes: number, parts: readonly Part[]): number[] {
  const parent = Array.from({ length: nodes }, (_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  for (const p of parts)
    if (conducts(p) && p.kind !== 'cell' && p.kind !== 'bulb') parent[find(p.a)] = find(p.b)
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
      return !s.short && lit.length > 0
    case 'open': {
      // A switch is open, nothing glows, and closing it would light a bulb.
      const open = parts.some((p) => p.kind === 'switch' && !p.closed)
      const closedAll = parts.map((p) => (p.kind === 'switch' ? { ...p, closed: true } : p))
      const s2 = solve(nodes, closedAll)
      return open && hasCell && lit.length === 0 && !s2.short && s2.bulbs.some((b) => b.lit)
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
