import '@/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import axe from 'axe-core'
import { Bench2D, layout, mouthOf, POUR_TILT, targetAt } from './Bench2D'
import type { BenchCup, BenchSource } from './bench-shared'

const sources: BenchSource[] = [
  { id: 'vinegar', label: 'Vinegar', icon: '🧪' },
  { id: 'soap', label: 'Soap', icon: '🧼' },
]
const cups: BenchCup[] = [
  { id: 'A', label: 'A', color: 'rgb(200,40,90)', colorName: 'pink_red' },
  { id: 'B', label: 'B', color: 'rgb(226,232,240)', colorName: null },
]

function setup(extra: Partial<Parameters<typeof Bench2D>[0]> = {}) {
  const onPour = vi.fn()
  render(<Bench2D cups={cups} sources={sources} onPour={onPour} stepId="s1" {...extra} />)
  return onPour
}

/** Drag a bottle (in viewBox units: jsdom has no layout, so client = viewBox). */
function drag(id: string, to: { x: number; y: number }) {
  const bottle = screen.getByTestId(`bottle-${id}`)
  const i = sources.findIndex((s) => s.id === id)
  const home = { x: layout(cups.length, sources.length, false).bottles[i], y: 46 }
  fireEvent.pointerDown(bottle, { pointerId: 1, clientX: home.x, clientY: home.y })
  fireEvent.pointerMove(bottle, {
    pointerId: 1,
    clientX: (home.x + to.x) / 2,
    clientY: (home.y + to.y) / 2,
  })
  fireEvent.pointerMove(bottle, { pointerId: 1, clientX: to.x, clientY: to.y })
  return {
    bottle,
    release: () => fireEvent.pointerUp(bottle, { pointerId: 1, clientX: to.x, clientY: to.y }),
  }
}

/** A bottle centre whose tilted mouth sits over the cup at `cupX`. */
function overCup(cupX: number) {
  const m = mouthOf(0, 0, POUR_TILT)
  return { x: cupX - m.x, y: 110 }
}

describe('Bench2D (P8-14)', () => {
  it('pours by dragging a bottle over a cup and letting go', () => {
    const onPour = setup()
    const cupB = layout(2, 2, false).cups[1]
    const { release } = drag('soap', overCup(cupB))
    expect(screen.getByTestId('cup-B')).toHaveAttribute('data-target', 'true')
    expect(screen.getByTestId('pour-stream')).toBeInTheDocument()
    release()
    expect(onPour).toHaveBeenCalledWith('soap', 'B')
  })

  it('follows the finger when the drawing is letterboxed in a wide box (B-107)', () => {
    const onPour = setup()
    // A 720×220 box shows the 360×220 drawing at scale 1, centred: 180 px bands each side.
    const svg = screen.getByTestId('bench-2d')
    svg.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 720, height: 220, right: 720, bottom: 220 }) as DOMRect
    const cupB = layout(2, 2, false).cups[1]
    const to = overCup(cupB)
    const bottle = screen.getByTestId('bottle-soap')
    const home = { x: layout(2, 2, false).bottles[1] + 180, y: 46 }
    fireEvent.pointerDown(bottle, { pointerId: 1, clientX: home.x, clientY: home.y })
    fireEvent.pointerMove(bottle, { pointerId: 1, clientX: to.x + 180, clientY: to.y })
    fireEvent.pointerUp(bottle, { pointerId: 1, clientX: to.x + 180, clientY: to.y })
    expect(onPour).toHaveBeenCalledWith('soap', 'B')
  })

  it('does not pour when the bottle is let go away from a cup', () => {
    const onPour = setup()
    const { release } = drag('vinegar', { x: 200, y: 60 })
    release()
    expect(onPour).not.toHaveBeenCalled()
  })

  it('pours by tapping a bottle and then a cup', () => {
    const onPour = setup()
    const bottle = screen.getByTestId('bottle-soap')
    fireEvent.pointerDown(bottle, { pointerId: 2, clientX: 70, clientY: 46 })
    fireEvent.pointerUp(bottle, { pointerId: 2, clientX: 71, clientY: 47 })
    expect(bottle).toHaveAttribute('data-chosen', 'true')
    fireEvent.click(screen.getByTestId('cup-A'))
    expect(onPour).toHaveBeenCalledWith('soap', 'A')
  })

  it('pours with the keyboard controls', () => {
    const onPour = setup()
    fireEvent.click(screen.getByRole('radio', { name: /Vinegar/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pour into Cup B' }))
    expect(onPour).toHaveBeenCalledWith('vinegar', 'B')
  })

  it('pours into the balloon bottle', () => {
    const onPour = vi.fn()
    render(
      <Bench2D
        cups={[]}
        sources={[sources[0]]}
        balloon={{ inflated: false }}
        onPour={onPour}
        stepId="s"
      />,
    )
    expect(screen.getByTestId('balloon')).toHaveAttribute('data-inflated', 'false')
    fireEvent.click(screen.getByTestId('balloon-bottle'))
    expect(onPour).toHaveBeenCalledWith('vinegar', null)
  })

  it('View only: the drawing ignores pointers and the pour controls are hidden', () => {
    const onPour = setup({ interaction: 'view' })
    fireEvent.click(screen.getByTestId('cup-A'))
    expect(onPour).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Pour into/ })).toBeNull()
  })

  it('Buttons only: bottles can be chosen but not dragged', () => {
    const onPour = setup({ interaction: 'buttons' })
    const { release } = drag('soap', overCup(layout(2, 2, false).cups[0]))
    release()
    expect(onPour).not.toHaveBeenCalled()
  })

  it('Buttons only: tapping a cup does not pour, as in 3D (B-118)', () => {
    const onPour = setup({ interaction: 'buttons' })
    fireEvent.click(screen.getByTestId('cup-A'))
    expect(onPour).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Pour into Cup A/ }))
    expect(onPour).toHaveBeenCalledWith('vinegar', 'A')
  })

  it('moves through the sources with the arrow keys, one tab stop (B-118)', () => {
    setup()
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1])
    fireEvent.keyDown(radios[0], { key: 'ArrowRight' })
    expect(screen.getAllByRole('radio')[1]).toHaveAttribute('aria-checked', 'true')
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[1])
    fireEvent.keyDown(screen.getAllByRole('radio')[1], { key: 'ArrowRight' })
    expect(screen.getAllByRole('radio')[0]).toHaveAttribute('aria-checked', 'true')
  })

  it('finds targets only above the rim', () => {
    const spots = [{ id: 'A', x: 100 }]
    expect(targetAt({ x: 100, y: 120 }, spots, null)).toBe('A')
    expect(targetAt({ x: 100, y: 190 }, spots, null)).toBeUndefined()
    expect(targetAt({ x: 200, y: 120 }, spots, 200)).toBeNull()
  })

  it('has no axe violations', async () => {
    const { container } = render(
      <Bench2D cups={cups} sources={sources} onPour={() => undefined} stepId="s1" />,
    )
    const r = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    })
    expect(r.violations.map((v) => v.id)).toEqual([])
  })
})
