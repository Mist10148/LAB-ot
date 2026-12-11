import '@/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useSpills } from './bench-shared'
import axe from 'axe-core'
import { layoutBench } from '@/features/bench/layout'
import { COMMIT_MS, HOLD_STILL_MS, pourZone } from '@/features/bench/interaction'
import { CATALOG } from '@/features/bench/catalog'
import { Bench2D, frame2D, toView2D } from './Bench2D'
import { sources, vessel } from './fixtures.test-utils'
import { useSettings } from '@/lib/settings'
import { BENCH_TILT_EVENT } from '@/features/bench/input/pointerBridge'

const vessels = [vessel('A', 'A', 'pink_red'), vessel('B', 'B')]

function setup(extra: Partial<Parameters<typeof Bench2D>[0]> = {}) {
  const onPour = vi.fn()
  render(<Bench2D vessels={vessels} sources={sources} onPour={onPour} stepId="s1" {...extra} />)
  return onPour
}

/** View coordinates of tray points (jsdom has no layout, so client = view units). */
function geometry() {
  const l = layoutBench(vessels, sources)
  const f = frame2D(l)
  const at = (id: string) => l.items.find((i) => i.id === id)!
  const row = at('A').z
  return {
    home: (id: string) => toView2D(f, at(id).x, 40, at(id).z),
    over: (id: string, dx = 0) => toView2D(f, at(id).x + dx, 120, row),
    zone: pourZone({ id: 'A', x: 0, z: 0, spec: CATALOG.cup }).radius,
  }
}

function drag(id: string, path: { x: number; y: number }[], offsetX = 0) {
  const g = geometry()
  const bottle = screen.getByTestId(`bottle-${id}`)
  const h = g.home(id)
  fireEvent.pointerDown(bottle, { pointerId: 1, clientX: h.x + offsetX, clientY: h.y })
  for (const p of path)
    fireEvent.pointerMove(bottle, { pointerId: 1, clientX: p.x + offsetX, clientY: p.y })
  const last = path.at(-1)!
  return () =>
    fireEvent.pointerUp(bottle, { pointerId: 1, clientX: last.x + offsetX, clientY: last.y })
}

/**
 * Carry a source to `path`, hold still, pull down to tip it past the pour angle, keep it
 * there for `holdMs`, and let go (P8-198). Needs fake timers (the gesture reads the time).
 */
function tipOver(id: string, path: { x: number; y: number }[], holdMs: number, offsetX = 0) {
  const bottle = screen.getByTestId(`bottle-${id}`)
  drag(id, path, offsetX)
  const last = path.at(-1)!
  act(() => void vi.advanceTimersByTime(HOLD_STILL_MS))
  fireEvent.pointerMove(bottle, { pointerId: 1, clientX: last.x + offsetX, clientY: last.y + 90 })
  act(() => void vi.advanceTimersByTime(holdMs))
  // Any move lets the bench count the time the stream spent in the mouth.
  fireEvent.pointerMove(bottle, { pointerId: 1, clientX: last.x + offsetX, clientY: last.y + 91 })
  return () => fireEvent.pointerUp(bottle, { pointerId: 1 })
}

describe('Bench2D (P8-14, P8-37)', () => {
  it('shows a still picture of bubbles instead of rising ones with reduced motion (B-127)', () => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true, // prefers-reduced-motion
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as typeof window.matchMedia
    setup({
      event: {
        vessel: 'A',
        source: 'soap',
        addedMl: 5,
        state: 'pink_red',
        volumeMl: 55,
        effects: ['fizz', 'bubbles'],
        timing: { delayMs: 250, durationMs: 6000, settleMs: 2500 },
        seq: 3,
      },
    })
    expect(screen.getByTestId('bubbles-still')).toBeInTheDocument()
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as typeof window.matchMedia
  })

  it('a tipped cup lies down, can be stood up by tap or button, and refuses pours (Job D)', () => {
    const onStandUp = vi.fn()
    const onPour = vi.fn()
    const tipped = vessel('A', 'A', null, {
      tipped: { dir: { x: 1, z: 0 }, spilledMl: 50, spill: null },
    })
    render(
      <Bench2D
        vessels={[tipped, vessel('B')]}
        sources={sources}
        onPour={onPour}
        onStandUp={onStandUp}
        stepId="s1"
      />,
    )
    expect(screen.getByTestId('cup-A')).toHaveAttribute('data-tipped', 'true')
    expect(screen.getByText(/Cup A: tipped over/)).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('cup-A'))
    expect(onStandUp).toHaveBeenCalledWith('A')
    expect(onPour).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Stand Cup A up' }))
    expect(onStandUp).toHaveBeenCalledTimes(2)
  })

  describe('tray choice (P8-172)', () => {
    afterEach(() => useSettings.getState().update({ benchTray: 'auto' }))

    it('Auto and Virtual tray draw the tray', () => {
      for (const benchTray of ['auto', 'virtual'] as const) {
        useSettings.getState().update({ benchTray })
        const { unmount } = render(
          <Bench2D vessels={vessels} sources={sources} onPour={vi.fn()} stepId="s1" />,
        )
        expect(screen.getByTestId('bench-tray-2d')).toBeInTheDocument()
        expect(screen.queryByTestId('bench-table-2d')).toBeNull()
        unmount()
      }
    })

    it('No tray draws a plain table top, and a cup still tips, spills and stands up', () => {
      useSettings.getState().update({ benchTray: 'none' })
      const onStandUp = vi.fn()
      const tipped = vessel('A', 'A', null, {
        tipped: { dir: { x: 1, z: 0 }, spilledMl: 50, spill: null },
      })
      render(
        <Bench2D
          vessels={[tipped, vessel('B')]}
          sources={sources}
          onPour={vi.fn()}
          onStandUp={onStandUp}
          stepId="s1"
        />,
      )
      expect(screen.getByTestId('bench-table-2d')).toBeInTheDocument()
      expect(screen.queryByTestId('bench-tray-2d')).toBeNull()
      expect(screen.getByTestId('cup-A')).toHaveAttribute('data-tipped', 'true')
      fireEvent.click(screen.getByRole('button', { name: 'Stand Cup A up' }))
      expect(onStandUp).toHaveBeenCalledWith('A')
    })
  })

  it('starts the colour fade after the reaction delay, as the 3D bench does (B-125)', () => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as typeof window.matchMedia
    setup({
      event: {
        vessel: 'A',
        source: 'soap',
        addedMl: 2,
        state: 'pink_red',
        volumeMl: 42,
        effects: [],
        timing: { delayMs: 300, durationMs: 4000, settleMs: 600 },
        seq: 1,
      },
    })
    const g = screen.getByTestId('cup-A').querySelector('[data-item]') as HTMLElement
    expect(g.style.getPropertyValue('--bench-fade')).toBe('4000ms')
    expect(g.style.getPropertyValue('--bench-fade-delay')).toBe('300ms')
  })

  it('carrying over the cups pours nothing; tipping it over a cup pours once (P8-198)', () => {
    vi.useFakeTimers()
    const onPour = setup()
    const g = geometry()
    drag('soap', [g.over('A'), g.over('B', -60), g.over('B')])
    expect(screen.queryByTestId('hand-stream')).not.toBeInTheDocument()
    expect(onPour).not.toHaveBeenCalled()
    fireEvent.pointerUp(screen.getByTestId('bottle-soap'), { pointerId: 1 })
    expect(onPour).not.toHaveBeenCalled()
    const release = tipOver('soap', [g.over('B', -60), g.over('B')], COMMIT_MS + 50)
    expect(screen.getByTestId('cup-B')).toHaveAttribute('data-target', 'true')
    expect(screen.getByTestId('hand-stream')).toBeInTheDocument()
    expect(screen.getByTestId('tilt-gauge')).toBeInTheDocument()
    expect(onPour).toHaveBeenCalledWith('soap', 'B', 'tilt')
    release()
    expect(onPour).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('a cancelled pointer over a cup drops the drag without pouring (P8-153)', () => {
    const onPour = setup()
    const g = geometry()
    drag('vinegar', [g.over('A', -(g.zone + 5))])
    fireEvent.pointerCancel(screen.getByTestId('bottle-vinegar'), { pointerId: 1 })
    expect(onPour).not.toHaveBeenCalled()
    expect(screen.queryByTestId('pour-stream')).not.toBeInTheDocument()
  })

  it('a wrist tilt from Hand mode tips the held source and pours (P8-202)', () => {
    vi.useFakeTimers()
    const onPour = setup()
    const g = geometry()
    drag('soap', [g.over('B', -60), g.over('B')])
    const wrist = (deg: number) =>
      act(() => void window.dispatchEvent(new CustomEvent(BENCH_TILT_EVENT, { detail: { deg } })))
    wrist(90)
    expect(screen.getByRole('meter', { name: 'Tilt' })).toHaveAttribute('aria-valuenow', '90')
    act(() => void vi.advanceTimersByTime(COMMIT_MS + 50))
    wrist(91)
    expect(onPour).toHaveBeenCalledWith('soap', 'B', 'tilt')
    fireEvent.pointerUp(screen.getByTestId('bottle-soap'), { pointerId: 1 })
    expect(onPour).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('a stream over the tray leaves a puddle and pours nothing (P8-199)', () => {
    vi.useFakeTimers()
    const onPour = setup()
    const g = geometry()
    expect(screen.queryAllByTestId('puddle')).toHaveLength(0)
    tipOver('vinegar', [g.over('A', -260)], 1000)()
    expect(onPour).not.toHaveBeenCalled()
    expect(screen.getAllByTestId('puddle')).toHaveLength(1)
    vi.useRealTimers()
  })

  it('clicking a blotch wipes the tray, with a tip on hover (P8-253)', () => {
    vi.useFakeTimers()
    setup()
    const g = geometry()
    tipOver('vinegar', [g.over('A', -260)], 1000)()
    const blotch = screen.getByTestId('puddle')
    expect(blotch).toHaveAttribute('aria-label', 'Click to wipe')
    fireEvent.pointerMove(blotch, { clientX: 5, clientY: 6 })
    expect(useSpills.getState().hover).toEqual({ x: 5, y: 6 })
    fireEvent.click(blotch)
    expect(screen.queryAllByTestId('puddle')).toHaveLength(0)
    expect(useSpills.getState().spills).toBe(0)
    vi.useRealTimers()
  })

  it('follows the finger when the drawing is letterboxed in a wide box (B-107)', () => {
    vi.useFakeTimers()
    const onPour = setup()
    // A 720×240 box shows the 360×240 drawing at scale 1, centred: 180 px bands each side.
    screen.getByTestId('bench-2d').getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 720, height: 240, right: 720, bottom: 240 }) as DOMRect
    const g = geometry()
    tipOver('soap', [g.over('B', -80), g.over('B')], COMMIT_MS + 50, 180)()
    expect(onPour).toHaveBeenCalledWith('soap', 'B', 'tilt')
    vi.useRealTimers()
  })

  it('pours by tapping a source and then a cup', () => {
    const onPour = setup()
    const bottle = screen.getByTestId('bottle-soap')
    fireEvent.pointerDown(bottle, { pointerId: 2, clientX: 70, clientY: 46 })
    fireEvent.pointerUp(bottle, { pointerId: 2, clientX: 71, clientY: 47 })
    expect(bottle).toHaveAttribute('data-chosen', 'true')
    fireEvent.click(screen.getByTestId('cup-A'))
    expect(onPour).toHaveBeenCalledWith('soap', 'A', 'tap')
  })

  it('pours with the keyboard controls', () => {
    const onPour = setup()
    fireEvent.click(screen.getByRole('radio', { name: /Vinegar/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pour into Cup B' }))
    expect(onPour).toHaveBeenCalledWith('vinegar', 'B', 'button')
  })

  it('shows each cup at the level its volume reaches and names its liquid', () => {
    setup()
    expect(Number(screen.getByTestId('cup-A').getAttribute('data-level'))).toBeGreaterThan(15)
    // The pill names the liquid and says how much is in the cup (P8-233).
    // The colour and the amount are two lines, so labels fit over their own cups.
    expect(screen.getByText('pink-red')).toBeInTheDocument()
    expect(screen.getAllByText(/^\d+ mL$/).length).toBeGreaterThan(0)
    expect(screen.getByLabelText(/^A · pink-red, \d+ ml$/)).toBeInTheDocument()
    expect(screen.getByTestId('marks-A')).toBeInTheDocument()
    expect(screen.getByText('B')).toBeInTheDocument()
  })

  it('draws a balloon on a bottle vessel and pours into it', () => {
    const onPour = vi.fn()
    render(
      <Bench2D
        vessels={[
          vessel('bottle', 'Bottle', null, { item: 'bottle', balloon: { inflated: false } }),
        ]}
        sources={sources}
        onPour={onPour}
        stepId="s1"
      />,
    )
    expect(screen.getByTestId('balloon')).toHaveAttribute('data-inflated', 'false')
    fireEvent.click(screen.getByTestId('balloon-bottle'))
    expect(onPour).toHaveBeenCalledWith('vinegar', 'bottle', 'tap')
  })

  it('View only: nothing pours and the pour controls are hidden', () => {
    const onPour = setup({ interaction: 'view' })
    fireEvent.click(screen.getByTestId('cup-A'))
    expect(onPour).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Pour into/ })).toBeNull()
  })

  it('Buttons only: sources can be chosen but not dragged, and cup taps do not pour (B-118)', () => {
    const onPour = setup({ interaction: 'buttons' })
    const g = geometry()
    drag('soap', [g.over('A', -80), g.over('A')])()
    fireEvent.click(screen.getByTestId('cup-A'))
    expect(onPour).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Pour into Cup A/ }))
    // The tap on the soap bottle chose it.
    expect(onPour).toHaveBeenCalledWith('soap', 'A', 'button')
  })

  it('moves through the sources with the arrow keys, one tab stop (B-118)', () => {
    setup()
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1])
    fireEvent.keyDown(radios[0], { key: 'ArrowRight' })
    expect(screen.getAllByRole('radio')[1]).toHaveAttribute('aria-checked', 'true')
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[1])
  })

  it('has no axe violations', async () => {
    const { container } = render(
      <Bench2D vessels={vessels} sources={sources} onPour={() => undefined} stepId="s1" />,
    )
    const r = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    })
    expect(r.violations).toEqual([])
  })
})

describe('putting a held bottle down (P8-240)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const hold = () => {
    const onPour = setup()
    const g = geometry()
    // Carry a bottle over Cup A and keep holding it.
    drag('vinegar', [g.over('A')])
    expect(screen.getByTestId('tilt-gauge')).toBeInTheDocument()
    return onPour
  }

  it('the button drops it and pours nothing', () => {
    const onPour = hold()
    fireEvent.click(screen.getByTestId('put-down'))
    expect(screen.queryByTestId('tilt-gauge')).toBeNull()
    expect(onPour).not.toHaveBeenCalled()
  })

  it('Escape drops it and pours nothing', () => {
    const onPour = hold()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('tilt-gauge')).toBeNull()
    expect(onPour).not.toHaveBeenCalled()
  })

  it('Escape with nothing held does nothing', () => {
    setup()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('tilt-gauge')).toBeNull()
  })

  it('after putting one down, another bottle can be picked up', () => {
    hold()
    fireEvent.keyDown(window, { key: 'Escape' })
    const g = geometry()
    drag('soap', [g.over('B')])
    expect(screen.getByTestId('tilt-gauge')).toBeInTheDocument()
  })

  describe('the cloth (P8-243)', () => {
    const cloth = (ml: number) => ({
      ...vessel('B', 'B', 'water'),
      cover: 'cloth' as const,
      volumeMl: ml,
    })

    it('shows the grains it caught once liquid has passed through', () => {
      setup({ vessels: [vessel('A', 'A'), cloth(120)] })
      expect(screen.getByTestId('cloth-B')).toBeInTheDocument()
      expect(screen.getByTestId('cloth-sand-B')).toBeInTheDocument()
    })

    it('has no sand patch while nothing has passed through', () => {
      setup({ vessels: [vessel('A', 'A'), cloth(0)] })
      expect(screen.getByTestId('cloth-B')).toBeInTheDocument()
      expect(screen.queryByTestId('cloth-sand-B')).toBeNull()
    })

    // P8-268: the stream stops on the cloth and what passes drips from under it.
    const decant = (seq: number, to: string) => ({
      vessel: to,
      source: 'vinegar',
      from: 'A',
      liquid: 'water',
      addedMl: 40,
      state: 'water',
      volumeMl: 40,
      effects: [],
      timing: { delayMs: 0, durationMs: 700, settleMs: 0 },
      seq,
    })

    it('a pour into the cloth cup lands on the cloth and drips through onto the liquid', () => {
      setup({ vessels: [vessel('A', 'A', 'water'), cloth(40)], event: decant(1, 'B') })
      const drip = screen.getByTestId('cloth-drip-B')
      expect(drip.querySelector('[data-testid="pour-stream"]')).not.toBeNull()
      expect(screen.getAllByTestId('pour-stream')).toHaveLength(2)
    })

    it('a cup without a cloth gets the plain stream and no drip', () => {
      setup({
        vessels: [vessel('A', 'A', 'water'), vessel('B', 'B', 'water')],
        event: decant(2, 'B'),
      })
      expect(screen.queryByTestId('cloth-drip-B')).toBeNull()
      expect(screen.getAllByTestId('pour-stream')).toHaveLength(1)
    })

    it('with reduced motion nothing falls: the still shows the cloth and its sand', () => {
      window.matchMedia = vi.fn().mockReturnValue({
        matches: true,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as typeof window.matchMedia
      setup({ vessels: [vessel('A', 'A', 'water'), cloth(40)], event: decant(3, 'B') })
      expect(screen.queryByTestId('cloth-drip-B')).toBeNull()
      expect(screen.queryByTestId('pour-stream')).toBeNull()
      expect(screen.getByTestId('cloth-sand-B')).toBeInTheDocument()
      window.matchMedia = vi.fn().mockReturnValue({
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as typeof window.matchMedia
    })
  })
})
