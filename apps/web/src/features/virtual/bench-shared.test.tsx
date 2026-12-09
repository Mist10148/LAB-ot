import '@/i18n'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import i18n from '@/i18n'
import { BenchControls } from './BenchControls'
import { colorSummary, cupName, useBenchPour } from './bench-shared'
import { vessel } from './fixtures.test-utils'

const t = i18n.t.bind(i18n)
const sources = [
  { id: 'vinegar', label: 'Vinegar' },
  { id: 'soap', label: 'Soap' },
]
const vessels = [vessel('A', 'A', 'pink_red'), vessel('B', 'B')]

describe('a refusal notice does not outlive the bench it described (P8-252)', () => {
  it('goes when the amounts change by other means, and stays while they do not', () => {
    const onPour = vi.fn().mockReturnValue({ ok: false, reason: 'full' })
    let list = [vessel('A', 'A', 'pink_red'), vessel('B', 'B')]
    const { result, rerender } = renderHook(() =>
      useBenchPour({ vessels: list, sources, onPour, stepId: 's1', t }),
    )
    act(() => void result.current.pour('A', 'soap', 'button'))
    expect(result.current.notice).toMatch(/Cup A is full/)
    rerender() // nothing changed: the refusal still describes the bench
    expect(result.current.notice).toMatch(/Cup A is full/)
    list = [{ ...list[0], volumeMl: 0 }, list[1]] // e.g. "start this step again"
    rerender()
    expect(result.current.notice).toBeNull()
  })
})

describe('useBenchPour (P8-13)', () => {
  it('pours from the chosen source and remembers the cup', () => {
    const onPour = vi.fn()
    const { result } = renderHook(() => useBenchPour({ vessels, sources, onPour, stepId: 's1' }))
    act(() => result.current.setSource('soap'))
    act(() => result.current.pour('B'))
    expect(onPour).toHaveBeenCalledWith('soap', 'B', 'button')
    expect(result.current.lastCup).toBe('B')
  })
  it('pours from a dragged source and selects it', () => {
    const onPour = vi.fn()
    const { result } = renderHook(() => useBenchPour({ vessels, sources, onPour, stepId: 's1' }))
    act(() => result.current.pour('A', 'soap', 'drag'))
    expect(onPour).toHaveBeenCalledWith('soap', 'A', 'drag')
    expect(result.current.source).toBe('soap')
  })
  it('falls back to the first source when the step changes its sources', () => {
    const onPour = vi.fn()
    const { result, rerender } = renderHook((p) => useBenchPour(p), {
      initialProps: { vessels, sources, onPour, stepId: 's1' },
    })
    act(() => result.current.setSource('soap'))
    rerender({ vessels, sources: [sources[0]], onPour, stepId: 's2' })
    expect(result.current.source).toBe('vinegar')
    expect(result.current.lastCup).toBeNull()
  })
  it('never pours when the step has no liquid', () => {
    const onPour = vi.fn()
    const { result } = renderHook(() =>
      useBenchPour({ vessels, sources: [], onPour, stepId: 's1' }),
    )
    act(() => result.current.pour('A'))
    expect(onPour).not.toHaveBeenCalled()
  })
})

describe('labels', () => {
  it('names bare letters as cups', () => {
    expect(cupName(t, 'A')).toBe('Cup A')
    expect(cupName(t, 'Water')).toBe('Water')
  })
  it('summarises only filled vessels, by name', () => {
    expect(colorSummary(t, vessels)).toBe('Cup A: pink-red, 50 mL')
  })
})

describe('full vessels (P8-30)', () => {
  it('announces a refused pour and clears it on the next one', () => {
    const onPour = vi
      .fn()
      .mockReturnValueOnce({ ok: false, reason: 'full' })
      .mockReturnValue({ ok: true })
    const { result } = renderHook(() => useBenchPour({ vessels, sources, onPour, stepId: 's1', t }))
    act(() => result.current.pour('A'))
    expect(result.current.notice).toBe('Cup A is full')
    act(() => result.current.pour('B'))
    expect(result.current.notice).toBeNull()
  })

  it('pours into the balloon vessel for a null target', () => {
    const onPour = vi.fn()
    const withBalloon = [
      ...vessels,
      vessel('bottle', 'Bottle', null, { balloon: { inflated: false } }),
    ]
    const { result } = renderHook(() =>
      useBenchPour({ vessels: withBalloon, sources, onPour, stepId: 's1' }),
    )
    act(() => result.current.pour(null))
    expect(onPour).toHaveBeenCalledWith('vinegar', 'bottle', 'button')
  })
})

describe('BenchControls', () => {
  it('pours with the keyboard controls and hides them in View only', () => {
    const onPour = vi.fn()
    function Harness({ showPour }: { showPour: boolean }) {
      const pour = useBenchPour({ vessels, sources, onPour, stepId: 's1' })
      return <BenchControls vessels={vessels} sources={sources} pour={pour} showPour={showPour} />
    }
    const { rerender } = render(<Harness showPour />)
    fireEvent.click(screen.getByRole('radio', { name: /Soap/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pour into Cup B' }))
    expect(onPour).toHaveBeenCalledWith('soap', 'B', 'button')
    rerender(<Harness showPour={false} />)
    expect(screen.queryByRole('button', { name: /Pour into/ })).toBeNull()
    expect(screen.getByText('Cup A: pink-red, 50 mL')).toBeInTheDocument()
  })
  it('number keys pour into that cup and U stands a cup up (P8-177)', () => {
    const onPour = vi.fn()
    const tippedB = [
      vessels[0],
      { ...vessels[1], tipped: { dir: { x: 1, z: 0 }, spilledMl: 0, spill: null } },
    ]
    function Harness() {
      const pour = useBenchPour({ vessels: tippedB, sources, onPour, stepId: 's1' })
      const standUp = (id: string) => {
        onStand(id)
        pour.standUp(id)
      }
      return <BenchControls vessels={tippedB} sources={sources} pour={{ ...pour, standUp }} />
    }
    const onStand = vi.fn()
    render(<Harness />)
    const radio = screen.getByRole('radio', { name: /Vinegar/ })
    radio.focus()
    fireEvent.keyDown(radio, { key: '2' })
    expect(onPour).toHaveBeenCalledWith('vinegar', 'B', 'button')
    fireEvent.keyDown(radio, { key: 'u' })
    expect(onStand).toHaveBeenCalledWith('B')
    // Keys with a modifier are the browser's, and a number with no cup does nothing.
    fireEvent.keyDown(radio, { key: '1', ctrlKey: true })
    fireEvent.keyDown(radio, { key: '9' })
    expect(onPour).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Pour into Cup B' })).toHaveAttribute(
      'aria-keyshortcuts',
      '2',
    )
    expect(screen.getByText(/Keys: 1–9 pour/)).toBeInTheDocument()
  })
})

describe('pour state fixes', () => {
  it('a refused pour does not mark the cup as poured into (B-144)', () => {
    const onPour = vi.fn(() => ({ ok: false as const, reason: 'full' as const }))
    const { result } = renderHook(() => useBenchPour({ vessels, sources, onPour, stepId: 's1', t }))
    act(() => result.current.pour('A'))
    expect(result.current.lastCup).toBeNull()
    expect(result.current.notice).toBe('Cup A is full')
  })
  it('a new step forgets the last step’s wobbles (B-143)', () => {
    const { result, rerender } = renderHook((p) => useBenchPour(p), {
      initialProps: { vessels, sources, onPour: vi.fn(), stepId: 's1' },
    })
    act(() => result.current.knock('B', 'wobble', { x: 1, z: 0 }))
    expect(result.current.motion('B').kind).toBe('wobble')
    rerender({ vessels, sources, onPour: vi.fn(), stepId: 's2' })
    expect(result.current.motion('B').kind).toBe('still')
  })
})

describe('the sun and the stir button are not bottles to pick (P8-256, P8-257)', () => {
  const widgets = [
    ...sources,
    { id: 'stir', label: 'Stir the mixture', action: 'stir' as const },
    { id: 'sun', label: 'Sun', action: 'sun' as const },
  ]
  it('are left out of the source list on the page, kept in the compact overlay', () => {
    const pour = { source: 'vinegar', canPour: true, pour: vi.fn(), setSource: vi.fn() }
    const { unmount } = render(
      <BenchControls vessels={vessels} sources={widgets} pour={pour as never} />,
    )
    expect(screen.queryByRole('radio', { name: /Sun/ })).toBeNull()
    expect(screen.queryByRole('radio', { name: /Stir/ })).toBeNull()
    expect(screen.getByRole('radio', { name: /Vinegar/ })).toBeInTheDocument()
    unmount()
    render(
      <BenchControls vessels={vessels} sources={widgets} pour={pour as never} variant="overlay" />,
    )
    expect(screen.getByRole('radio', { name: /Sun/ })).toBeInTheDocument()
  })

  it('using one never changes which bottle is picked', () => {
    const onPour = vi.fn().mockReturnValue({ ok: true })
    const { result } = renderHook(() =>
      useBenchPour({ vessels, sources: widgets, onPour, stepId: 's1', t }),
    )
    act(() => result.current.setSource('vinegar'))
    act(() => void result.current.pour('A', 'stir', 'button'))
    expect(onPour).toHaveBeenCalledWith('stir', 'A', 'button')
    expect(result.current.source).toBe('vinegar')
  })
})
