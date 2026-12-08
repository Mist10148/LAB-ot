/**
 * Both benches send the same engine calls for the same actions (P8-29, BENCH-ART §1).
 * The 2D bench is driven through its DOM (pointer events on the SVG); the 3D bench
 * through its own path: camera rays turned into tray points (`rayToTray`) and fed to
 * the shared PourDrag, exactly as `BenchScene` does. Buttons are the same component.
 */
import '@/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Matrix4, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three'
import { CATALOG } from '@/features/bench/catalog'
import {
  COMMIT_MS,
  HOLD_STILL_MS,
  PourDrag,
  resolvePourTarget,
  TiltGesture,
  type PourVia,
} from '@/features/bench/interaction'
import { layoutBench } from '@/features/bench/layout'
import { rimY } from '@/features/bench/profile'
import { Bench2D, frame2D, toView2D } from './Bench2D'
import { sources, vessel } from './fixtures.test-utils'
import { rayToTray, steerLiftMm } from './scene3d'
import { MM } from './three/geometry'
import { fitView } from './VirtualBench'

const vessels = ['A', 'B', 'C'].map((id) => vessel(id))
const layout = layoutBench(vessels, sources)
const at = (id: string) => layout.items.find((i) => i.id === id)!
type Call = [string, string, PourVia]

/**
 * The scripted lesson (P8-198): carry soap over C, hold still, pull down to tip it and keep
 * pouring; carry vinegar to the tray left of A and tip it there (a miss: nothing poured).
 */
const SCRIPT = [
  { source: 'soap', path: [-200, -90, -20, 0], over: 'C' },
  { source: 'vinegar', path: [-260, -230, -200], over: 'A' },
]
/** Pixels pulled down after the rest: well past the pour angle. */
const PULL_PX = 90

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
    let p = home
    for (const dx of step.path) {
      p = toView2D(f, at(step.over).x + dx, 120, at(step.over).z)
      fireEvent.pointerMove(el, { pointerId: 1, clientX: p.x, clientY: p.y })
    }
    act(() => void vi.advanceTimersByTime(HOLD_STILL_MS))
    fireEvent.pointerMove(el, { pointerId: 1, clientX: p.x, clientY: p.y + PULL_PX })
    act(() => void vi.advanceTimersByTime(COMMIT_MS + 50))
    fireEvent.pointerMove(el, { pointerId: 1, clientX: p.x, clientY: p.y + PULL_PX + 1 })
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
    (id) => CATALOG[sources.find((s) => s.id === id)!.item!],
  )
  const lift = steerLiftMm(targets.map((t) => rimY(t.spec)))
  const ray = new Raycaster()
  // As BenchScene: a finger's screen pixels drive the same TiltGesture (800×500 canvas).
  const px = (ndc: Vector3) => ({ x: (ndc.x + 1) * 400, y: (1 - ndc.y) * 250 })
  const gesture = new TiltGesture()
  for (const step of SCRIPT) {
    drag.begin(step.source, { x: at(step.source).x, z: at(step.source).z })
    let finger = { x: 0, y: 0 }
    for (const [i, dx] of step.path.entries()) {
      // A finger at the screen point above that tray position.
      const ndc = new Vector3((at(step.over).x + dx) * MM, lift * MM, at(step.over).z * MM).project(
        cam,
      )
      finger = px(ndc)
      if (i === 0) gesture.start(finger.x, finger.y, Date.now())
      const tilt = gesture.point(finger.x, finger.y, Date.now(), drag.tilt)
      ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam)
      if (tilt === null) drag.move(rayToTray(ray.ray, tray, lift, layout)!)
    }
    vi.advanceTimersByTime(HOLD_STILL_MS)
    drag.setTilt(gesture.point(finger.x, finger.y + PULL_PX, Date.now(), drag.tilt)!)
    vi.advanceTimersByTime(COMMIT_MS + 50)
    drag.tick()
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
  it('for tipping by hand, misses, taps and buttons', () => {
    const two = run2D()
    const three = run3D()
    expect(two).toEqual([
      ['soap', 'C', 'tilt'],
      ['soap', 'B', 'tap'],
      ['soap', 'C', 'button'],
    ])
    expect(three).toEqual(two)
  })
})

/**
 * Carrying (P8-197): a drag never knocks anything, however fast. The vinegar is swept
 * across cups A and B quickly and the soap slowly over C, in both benches; no vessel is
 * knocked and nothing is poured (nobody tipped the source).
 */
type Knocked = [string, string, string]
const CARRIES = [
  { source: 'vinegar', over: 'A', path: [-160, -100, -40, 20, 80, 140, 200], ms: 10 },
  { source: 'soap', over: 'C', path: [-70, -62, -54, -46, -38, -30, -22], ms: 60 },
]

function carry2D(): Knocked[] {
  vi.useFakeTimers()
  const calls: Knocked[] = []
  render(
    <Bench2D
      vessels={vessels}
      sources={sources}
      onPour={(s, v, via) => void calls.push(['pour', `${s}>${v}`, via])}
      onKnock={(v, kind) => void calls.push(['knock', v, kind])}
      stepId="s1"
    />,
  )
  const f = frame2D(layout)
  for (const step of CARRIES) {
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

function carry3D(): Knocked[] {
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
    (id) => CATALOG[sources.find((s) => s.id === id)!.item!],
  )
  const lift = steerLiftMm(targets.map((t) => rimY(t.spec)))
  const ray = new Raycaster()
  for (const step of CARRIES) {
    drag.begin(step.source, { x: at(step.source).x, z: at(step.source).z }, Date.now())
    for (const dx of step.path) {
      vi.advanceTimersByTime(step.ms)
      const ndc = new Vector3((at(step.over).x + dx) * MM, lift * MM, at(step.over).z * MM).project(
        cam,
      )
      ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam)
      drag.move(rayToTray(ray.ray, new Matrix4(), lift, layout)!, Date.now())
    }
    drag.end()
    vi.advanceTimersByTime(1000)
  }
  vi.useRealTimers()
  return calls
}

describe('a carry knocks nothing, in 2D and 3D alike (P8-197)', () => {
  it('neither a fast nor a slow carry over the cups knocks or pours', () => {
    expect(carry2D()).toEqual([])
    expect(carry3D()).toEqual([])
  })
})

describe('pointing at a cup pours into it (B-193)', () => {
  it('a finger on a cup mouth on screen aims the held mouth over that cup', () => {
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
    const lift = steerLiftMm(targets.map((t) => rimY(t.spec)))
    const ray = new Raycaster()
    for (const t of targets) {
      const drag = new PourDrag(
        () => targets,
        () => true,
        () => CATALOG.bottle,
      )
      drag.begin('soap', { x: at('soap').x, z: at('soap').z })
      // The point the student sees: the middle of the cup's mouth.
      const ndc = new Vector3(t.x * MM, rimY(t.spec) * MM, t.z * MM).project(cam)
      ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam)
      drag.move(rayToTray(ray.ray, new Matrix4(), lift, layout)!)
      drag.setTilt(100)
      expect(resolvePourTarget(drag.spoutPoint(), 100, targets)?.id).toBe(t.id)
    }
  })
})
