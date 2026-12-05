/**
 * Plane-to-plane perspective transform (homography): Paper Mode's page (P7-03), the
 * reference mat in the colour reader (P3-05) and the tray anchored to it (P5-04).
 * Pure functions, unit-tested; no image library needed.
 */

export interface Point {
  x: number
  y: number
}

/** Row-major 3×3 matrix with h[8] = 1. */
export type Homography = number[]

/**
 * Hartley normalisation: move the points' centroid to the origin and scale them so the
 * mean distance is √2. This keeps the linear system well conditioned for pixel and mm inputs.
 */
function normaliser(pts: readonly Point[]): Homography {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
  const d = pts.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / pts.length
  const k = d > 0 ? Math.SQRT2 / d : 1
  return [k, 0, -k * cx, 0, k, -k * cy, 0, 0, 1]
}

export function multiply(a: Homography, b: Homography): Homography {
  const out = new Array<number>(9).fill(0)
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      for (let k = 0; k < 3; k++) out[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c]
  return out
}

export function invert(m: Homography): Homography | null {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null
  const inv = [
    A,
    -(b * i - c * h),
    b * f - c * e,
    B,
    a * i - c * g,
    -(a * f - c * d),
    C,
    -(a * h - b * g),
    a * e - b * d,
  ].map((v) => v / det)
  return inv.map((v) => v / inv[8])
}

export function project(m: Homography, p: Point): Point {
  const w = m[6] * p.x + m[7] * p.y + m[8]
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w }
}

/** Solve A·x = b in place (Gaussian elimination with partial pivoting). */
function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length
  for (let col = 0; col < n; col++) {
    let piv = col
    for (let r = col + 1; r < n; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r
    if (Math.abs(A[piv][col]) < 1e-12) return null
    ;[A[col], A[piv]] = [A[piv], A[col]]
    ;[b[col], b[piv]] = [b[piv], b[col]]
    for (let r = col + 1; r < n; r++) {
      const f = A[r][col] / A[col][col]
      for (let c = col; c < n; c++) A[r][c] -= f * A[col][c]
      b[r] -= f * b[col]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]
    for (let c = r + 1; c < n; c++) s -= A[r][c] * x[c]
    x[r] = s / A[r][r]
  }
  return x.every(Number.isFinite) ? x : null
}

/**
 * Homography that maps each `src[i]` to `dst[i]` (least squares when there are more than
 * four pairs). Returns null for degenerate input, such as collinear points.
 */
export function solveHomography(src: readonly Point[], dst: readonly Point[]): Homography | null {
  if (src.length !== dst.length || src.length < 4) return null
  const Ts = normaliser(src)
  const Td = normaliser(dst)
  const s = src.map((p) => project(Ts, p))
  const d = dst.map((p) => project(Td, p))
  // Normal equations (AᵀA)h = Aᵀb for the 8 unknowns, two rows per point pair.
  const AtA = Array.from({ length: 8 }, () => new Array<number>(8).fill(0))
  const Atb = new Array<number>(8).fill(0)
  const add = (row: number[], rhs: number) => {
    for (let i = 0; i < 8; i++) {
      Atb[i] += row[i] * rhs
      for (let j = 0; j < 8; j++) AtA[i][j] += row[i] * row[j]
    }
  }
  s.forEach((p, i) => {
    const q = d[i]
    add([p.x, p.y, 1, 0, 0, 0, -p.x * q.x, -p.y * q.x], q.x)
    add([0, 0, 0, p.x, p.y, 1, -p.x * q.y, -p.y * q.y], q.y)
  })
  const h = solveLinear(AtA, Atb)
  if (!h) return null
  const Hn: Homography = [...h, 1]
  const TdInv = invert(Td)
  if (!TdInv) return null
  const H = multiply(multiply(TdInv, Hn), Ts)
  if (!H.every(Number.isFinite) || Math.abs(H[8]) < 1e-12) return null
  return H.map((v) => v / H[8])
}

/** Root-mean-square distance between projected `src` points and `dst`. */
export function reprojectionError(m: Homography, src: readonly Point[], dst: readonly Point[]) {
  const sq = src.reduce((sum, p, i) => {
    const q = project(m, p)
    return sum + (q.x - dst[i].x) ** 2 + (q.y - dst[i].y) ** 2
  }, 0)
  return Math.sqrt(sq / src.length)
}

/** True when the four points form a convex quadrilateral (either winding). */
export function isConvexQuad(q: readonly Point[]): boolean {
  if (q.length !== 4 || !q.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) return false
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i]
    const b = q[(i + 1) % 4]
    const c = q[(i + 2) % 4]
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1e-9) return false
    const s = Math.sign(cross)
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}

export function polygonArea(q: readonly Point[]): number {
  let a = 0
  for (let i = 0; i < q.length; i++) {
    const p = q[i]
    const n = q[(i + 1) % q.length]
    a += p.x * n.y - n.x * p.y
  }
  return a / 2
}
