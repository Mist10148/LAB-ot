/**
 * Both benches send the same engine calls for the same actions (P8-29, BENCH-ART §1).
 * The 2D bench is driven through its DOM (pointer events on the SVG); the 3D bench
 * through its own path: camera rays turned into tray points (`rayToTray`) and fed to
 * the shared PourDrag, exactly as `BenchScene` does. Buttons are the same component.
 */
import '@/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Matrix4, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three'
import { CATALOG, itemHeight } from '@/features/bench/catalog'
import { PourDrag, type PourVia } from '@/features/bench/interaction'
import { layoutBench } from '@/features/bench/layout'
import { retainedMl } from '@/features/bench/motion'
import { rimY } from '@/features/bench/profile'
import { tip, totalMl, type BenchContents } from '@/features/rules/reactions'
import { Bench2D, frame2D, toView2D } from './Bench2D'
import { sources, vessel } from './fixtures.test-utils'
import { rayToTray } from './scene3d'
import { MM } from './three/geometry'
import { fitView } from './VirtualBench'

const vessels = ['A', 'B', 'C'].map((id) => vessel(id))
const layout = layoutBench(vessels, sources)
const at = (id: string) => layout.items.find((i) => i.id === id)!
type Call = [string, string, PourVia]

/** The scripted lesson: drag soap over C and hold, release; drag vinegar to just short of A. */
const SCRIPT = [
  { source: 'soap', path: [-200, -90, -20, 0], over: 'C', hold: true },
  { source: 'vinegar', path: [-260, -110, -58], over: 'A', hold: false },
]

function run2D(): Call[] {
  vi.useFakeTimers()
  const calls: Call[] = []
  render(
    <Bench2D
      vessels={vessels}
      sources={sources}
      onPour={(s, v, via) => void calls.push([s, v, via])}
      stepId="s1"
    />,
  )
  const f = frame2D(layout)
  for (const step of SCRIPT) {
    const el = screen.getByTestId(`bottle-${step.source}`)
    const home = toView2D(f, at(step.source).x, 40, at(step.source).z)
    fireEvent.pointerDown(el, { pointerId: 1, clientX: home.x, clientY: home.y })
    for (const dx of step.path) {
      const p = toView2D(f, at(step.over).x + dx, 120, at(step.over).z)
      fireEvent.pointerMove(el, { pointerId: 1, clientX: p.x, clientY: p.y })
    }
    if (step.hold) act(() => void vi.advanceTimersByTime(400))
    fireEvent.pointerUp(el, { pointerId: 1 })
  }
  fireEvent.click(screen.getByRole('radio', { name: /Soap/ }))
  fireEvent.click(screen.getByTestId('cup-B'))
  fireEvent.click(screen.getByRole('button', { name: 'Pour into Cup C' }))
  vi.useRealTimers()
  return calls
}

function run3D(): Call[] {
  vi.useFakeTimers()
  const calls: Call[] = []
  // The bench's camera, looking at the tray the way the 3D bench frames it.
  const view = fitView(layout, 1.6)
  const cam = new PerspectiveCamera(32, 1.6, 0.01, 20)
  cam.position.set(...view.position)
  cam.lookAt(...view.target)
  cam.updateMatrixWorld()
  const tray = new Matrix4() // the plain 3D view: tray at the origin
  const targets = vessels.map((v) => ({
    id: v.id,
    x: at(v.id).x,
    z: at(v.id).z,
    spec: CATALOG[v.item],
  }))
  const pour = (s: string, v: string, via: PourVia) => void calls.push([s, v, via])
  const drag = new PourDrag(
    () => targets,
    pour,
    (id) => itemHeight(CATALOG[sources.find((s) => s.id === id)!.item!]),
  )
  const lift = Math.max(...targets.map((t) => rimY(t.spec))) + 30
  const ray = new Raycaster()
  for (const step of SCRIPT) {
    drag.begin(step.source, { x: at(step.source).x, z: at(step.source).z })
    for (const dx of step.path) {
      // A finger at the screen point above that tray position.
      const ndc = new Vector3((at(step.over).x + dx) * MM, lift * MM, at(step.over).z * MM).project(
        cam,
      )
      ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam)
      const p = rayToTray(ray.ray, tray, lift, layout)!
      drag.move(p)
    }
    if (step.hold) vi.advanceTimersByTime(400)
    drag.end()
  }
  // Tap: choose soap, tap cup B (BenchScene: bench.pour(id, undefined, 'tap')); button.
  const chosen = 'soap'
  pour(chosen, 'B', 'tap')
  pour(chosen, 'C', 'button')
  vi.useRealTimers()
  return calls
}

describe('2D and 3D send the same engine calls (P8-29)', () => {
  it('for drags, holds, near misses, taps and buttons', () => {
    const two = run2D()
    const three = run3D()
    expect(two).toEqual([
      ['soap', 'C', 'tilt'],
      ['vinegar', 'A', 'drag'],
      ['soap', 'B', 'tap'],
      ['soap', 'C', 'button'],
    ])
    expect(three).toEqual(two)
  })
})

/**
 * Knocks (Job D): a fast drag of the vinegar across cups A and B tips them, a slower one
 * over C only wobbles it. 2D through its DOM, 3D through rays and the shared PourDrag.
 */
type Knocked = [string, string, string]
type Tip = [string, { x: number; z: number }]
const KNOCKS = [
  { source: 'vinegar', over: 'A', path: [-160, -100, -40, 20, 80, 140, 200], ms: 10 },
  { source: 'soap', over: 'C', path: [-70, -62, -54, -46, -38, -30, -22], ms: 10 },
]

function knock2D(tips: Tip[] = []): Knocked[] {
  vi.useFakeTimers()
  const calls: Knocked[] = []
  render(
    <Bench2D
      vessels={vessels}
      sources={sources}
      onPour={(s, v, via) => void calls.push(['pour', `${s}>${v}`, via])}
      onKnock={(v, kind, dir) => {
        calls.push(['knock', v, kind])
        if (kind === 'tip') tips.push([v, dir])
      }}
      stepId="s1"
    />,
  )
  const f = frame2D(layout)
  for (const step of KNOCKS) {
    const el = screen.getByTestId(`bottle-${step.source}`)
    const home = toView2D(f, at(step.source).x, 40, at(step.source).z)
    fireEvent.pointerDown(el, { pointerId: 1, clientX: home.x, clientY: home.y })
    for (const dx of step.path) {
      act(() => void vi.advanceTimersByTime(step.ms))
      const p = toView2D(f, at(step.over).x + dx, 120, at(step.over).z)
      fireEvent.pointerMove(el, { pointerId: 1, clientX: p.x, clientY: p.y })
    }
    fireEvent.pointerUp(el, { pointerId: 1 })
    act(() => void vi.advanceTimersByTime(1000))
  }
  vi.useRealTimers()
  return calls
}

function knock3D(tips: Tip[] = []): Knocked[] {
  vi.useFakeTimers()
  const calls: Knocked[] = []
  const view = fitView(layout, 1.6)
  const cam = new PerspectiveCamera(32, 1.6, 0.01, 20)
  cam.position.set(...view.position)
  cam.lookAt(...view.target)
  cam.updateMatrixWorld()
  const targets = vessels.map((v) => ({
    id: v.id,
    x: at(v.id).x,
    z: at(v.id).z,
    spec: CATALOG[v.item],
  }))
  const drag = new PourDrag(
    () => targets,
    (s, v, via) => void calls.push(['pour', `${s}>${v}`, via]),
    (id) => itemHeight(CATALOG[sources.find((s) => s.id === id)!.item!]),
  )
  // As BenchScene sets it up.
  drag.knocks = {
    standing: () => vessels.map((v) => ({ ...at(v.id), r: CATALOG[v.item].footprint })),
    radius: (id) => CATALOG[sources.find((s) => s.id === id)!.item!].footprint,
    onKnock: (v, kind, dir) => {
      calls.push(['knock', v, kind])
      if (kind === 'tip') tips.push([v, dir])
    },
  }
  const lift = Math.max(...targets.map((t) => rimY(t.spec))) + 30
  const ray = new Raycaster()
  for (const step of KNOCKS) {
    drag.begin(step.source, { x: at(step.source).x, z: at(step.source).z })
    for (const dx of step.path) {
      vi.advanceTimersByTime(step.ms)
      const ndc = new Vector3((at(step.over).x + dx) * MM, lift * MM, at(step.over).z * MM).project(
        cam,
      )
      ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam)
      drag.move(rayToTray(ray.ray, new Matrix4(), lift, layout)!)
    }
    drag.end()
    vi.advanceTimersByTime(1000)
  }
  vi.useRealTimers()
  return calls
}

describe('2D and 3D knock the same items over (Job D)', () => {
  it('a fast drag tips, a slower one wobbles, in both benches', () => {
    const two = knock2D()
    const three = knock3D()
    const knocks = two.filter((c) => c[0] === 'knock')
    expect(knocks).toContainEqual(['knock', 'A', 'tip'])
    expect(knocks).toContainEqual(['knock', 'B', 'tip'])
    expect(knocks).toContainEqual(['knock', 'C', 'wobble'])
    expect(three).toEqual(two)
  })
})

/**
 * The rules engine's outcome (P8-60): the same scripted drag on the simple (Quirky)
 * backend tips the same vessels and spills the same amounts in 2D and 3D. Real physics
 * may differ in exact poses, never in what the rules engine is asked.
 */
describe('2D and 3D give the rules engine the same outcome (P8-60)', () => {
  const start: BenchContents = {
    A: { contents: { water: 60 }, state: 'water' },
    B: { contents: { water: 40 }, state: 'water' },
    C: { contents: { water: 20 }, state: 'water' },
  }
  /** Applies each tip as the lesson player does (`tipVessel` → `tip`). */
  function outcome(tips: Tip[]) {
    let c = start
    for (const [id, dir] of tips) {
      const out = tip(c, id, dir, (ml) => retainedMl('cup', ml))
      if (out) c = out.contents
    }
    return Object.fromEntries(
      Object.entries(c).map(([id, v]) => [
        id,
        v.tipped ? { tipped: true, spilledMl: v.tipped.spilledMl, left: totalMl(v) } : null,
      ]),
    )
  }

  it('the same vessels tip and the same liquid spills', () => {
    const two: Tip[] = []
    const three: Tip[] = []
    knock2D(two)
    knock3D(three)
    const o2 = outcome(two)
    expect(o2).toEqual({
      A: { tipped: true, spilledMl: 60, left: 0 },
      B: { tipped: true, spilledMl: 40, left: 0 },
      // The fast drag runs on past B and stops over C: that is a pour into C, not a hit
      // (B-172), so C stays up in both benches.
      C: null,
    })
    expect(outcome(three)).toEqual(o2)
  })
})
