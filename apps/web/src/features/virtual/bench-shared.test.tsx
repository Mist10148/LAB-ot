import '@/i18n'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import i18n from '@/i18n'
import { BenchControls } from './BenchControls'
import { colorSummary, cupName, useBenchPour, type BenchCup } from './bench-shared'

const t = i18n.t.bind(i18n)
const sources = [
  { id: 'vinegar', label: 'Vinegar' },
  { id: 'soap', label: 'Soap' },
]
const cups: BenchCup[] = [
  { id: 'A', label: 'A', color: 'rgb(1,2,3)', colorName: 'pink_red' },
  { id: 'B', label: 'B', color: 'rgb(1,2,3)', colorName: null },
]

describe('useBenchPour (P8-13)', () => {
  it('pours from the chosen source and remembers the cup', () => {
    const onPour = vi.fn()
    const { result } = renderHook(() => useBenchPour({ sources, onPour, stepId: 's1' }))
    act(() => result.current.setSource('soap'))
    act(() => result.current.pour('B'))
    expect(onPour).toHaveBeenCalledWith('soap', 'B')
    expect(result.current.lastCup).toBe('B')
  })
  it('pours from a dragged source and selects it', () => {
    const onPour = vi.fn()
    const { result } = renderHook(() => useBenchPour({ sources, onPour, stepId: 's1' }))
    act(() => result.current.pour('A', 'soap'))
    expect(onPour).toHaveBeenCalledWith('soap', 'A')
    expect(result.current.source).toBe('soap')
  })
  it('falls back to the first source when the step changes its sources', () => {
    const onPour = vi.fn()
    const { result, rerender } = renderHook((p) => useBenchPour(p), {
      initialProps: { sources, onPour, stepId: 's1' },
    })
    act(() => result.current.setSource('soap'))
    rerender({ sources: [sources[0]], onPour, stepId: 's2' })
    expect(result.current.source).toBe('vinegar')
    expect(result.current.lastCup).toBeNull()
  })
  it('never pours when the step has no liquid', () => {
    const onPour = vi.fn()
    const { result } = renderHook(() => useBenchPour({ sources: [], onPour, stepId: 's1' }))
    act(() => result.current.pour('A'))
    expect(onPour).not.toHaveBeenCalled()
  })
})

describe('labels', () => {
  it('names bare letters as cups', () => {
    expect(cupName(t, 'A')).toBe('Cup A')
    expect(cupName(t, 'Water')).toBe('Water')
  })
  it('summarises only coloured cups', () => {
    expect(colorSummary(t, cups)).toBe('Cup A: pink red')
  })
})

describe('BenchControls', () => {
  it('pours with the keyboard controls and hides them in View only', () => {
    const onPour = vi.fn()
    function Harness({ showPour }: { showPour: boolean }) {
      const pour = useBenchPour({ sources, onPour, stepId: 's1' })
      return <BenchControls cups={cups} sources={sources} pour={pour} showPour={showPour} />
    }
    const { rerender } = render(<Harness showPour />)
    fireEvent.click(screen.getByRole('radio', { name: /Soap/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pour into Cup B' }))
    expect(onPour).toHaveBeenCalledWith('soap', 'B')
    rerender(<Harness showPour={false} />)
    expect(screen.queryByRole('button', { name: /Pour into/ })).toBeNull()
    expect(screen.getByText('Cup A: pink red')).toBeInTheDocument()
  })
})
