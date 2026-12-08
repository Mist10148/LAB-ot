import '@/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import axe from 'axe-core'
import { layoutBench } from '@/features/bench/layout'
import { pourZone } from '@/features/bench/interaction'
import { CATALOG } from '@/features/bench/catalog'
import { Bench2D, frame2D, toView2D } from './Bench2D'
import { sources, vessel } from './fixtures.test-utils'
import { useSettings } from '@/lib/settings'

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

  it('pours once the dragged source rests tipped over a cup, not on the way past cup A', () => {
    vi.useFakeTimers()
    const onPour = setup()
    const g = geometry()
    const release = drag('soap', [g.over('B', -150), g.over('B', -60), g.over('B')])
    expect(screen.getByTestId('cup-B')).toHaveAttribute('data-target', 'true')
    expect(screen.queryByTestId('pour-stream')).not.toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(300))
    expect(onPour).not.toHaveBeenCalled()
    release()
    expect(onPour).toHaveBeenCalledWith('soap', 'B', 'tilt')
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

  it('pours a near miss when let go, and nothing when let go far away', () => {
    const onPour = setup()
    const g = geometry()
    drag('vinegar', [g.over('A', -(g.zone + 5))])()
    expect(onPour).toHaveBeenCalledWith('vinegar', 'A', 'drag')
    onPour.mockClear()
    drag('vinegar', [g.over('A', -260)])()
    expect(onPour).not.toHaveBeenCalled()
  })

  it('follows the finger when the drawing is letterboxed in a wide box (B-107)', () => {
    const onPour = setup()
    // A 720×240 box shows the 360×240 drawing at scale 1, centred: 180 px bands each side.
    screen.getByTestId('bench-2d').getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 720, height: 240, right: 720, bottom: 240 }) as DOMRect
    const g = geometry()
    drag('soap', [g.over('B', -80), g.over('B')], 180)()
    expect(onPour).toHaveBeenCalledWith('soap', 'B', 'drag')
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
    expect(screen.getByText('pink-red')).toBeInTheDocument()
    expect(screen.getByLabelText('A · pink-red')).toBeInTheDocument()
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
