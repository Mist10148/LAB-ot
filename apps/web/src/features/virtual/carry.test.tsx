// P8-242, P8-257: carry a cup (or the sun) over a cup and let go; same action as a tap.
import '@/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { carryOver, CarryLayer, carrySourceOf, useCarry } from './carry'
import { vessel } from './fixtures.test-utils'
import type { BenchPour, BenchSource } from './bench-shared'

const sources = [
  { id: 'water', label: 'Water' },
  { id: 'decant', label: 'Cup A', from: 'A', into: ['B'] },
  { id: 'sun', label: 'Sun', action: 'sun', into: ['D'] },
] as BenchSource[]
const targets = [
  { id: 'A', x: 100, y: 100, r: 40 },
  { id: 'B', x: 300, y: 100, r: 40 },
  { id: 'D', x: 500, y: 100, r: 40 },
]

describe('carryOver', () => {
  it('finds the nearest allowed cup, never the one carried, never a wrong one', () => {
    const decant = sources[1]
    expect(carryOver(decant, targets, 295, 110)).toBe('B')
    expect(carryOver(decant, targets, 100, 100)).toBeNull() // its own cup
    expect(carryOver(decant, targets, 500, 100)).toBeNull() // not a cup it pours into
    expect(carryOver(decant, targets, 200, 100)).toBeNull() // empty tray
  })
})

describe('carrySourceOf', () => {
  it('is the source that pours out of the cup', () => {
    expect(carrySourceOf('A', sources)?.id).toBe('decant')
    expect(carrySourceOf('B', sources)).toBeUndefined()
  })
})

describe('CarryLayer', () => {
  const setup = (canPour = true) => {
    const pour = {
      canPour,
      pour: vi.fn(),
      source: 'water',
      setSource: vi.fn(),
    } as unknown as BenchPour
    render(
      <CarryLayer
        sources={sources}
        vessels={[vessel('A', 'A'), vessel('B', 'B'), vessel('D', 'D')]}
        pour={pour}
      />,
    )
    useCarry.getState().setTargets(() => targets)
    return pour
  }
  const down = () =>
    useCarry.getState().begin!('decant', { clientX: 100, clientY: 100, pointerId: 1 })
  const move = (x: number, y: number) =>
    act(() => void fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: y }))
  const up = (x: number, y: number) =>
    act(() => void fireEvent.pointerUp(window, { pointerId: 1, clientX: x, clientY: y }))

  it('pours when let go over a cup it may go to, with the tap action', () => {
    const pour = setup()
    act(() => down())
    move(200, 100)
    move(298, 104)
    expect(screen.getByTestId('carry-ghost')).toHaveTextContent('Cup A → Cup B')
    up(298, 104)
    expect(pour.pour).toHaveBeenCalledWith('B', 'decant', 'tap')
    expect(screen.queryByTestId('carry-ghost')).toBeNull()
  })

  it('does nothing when let go on empty tray, or after Escape', () => {
    const pour = setup()
    act(() => down())
    move(200, 100)
    up(200, 100)
    act(() => down())
    move(298, 100)
    act(() => void fireEvent.keyDown(window, { key: 'Escape' }))
    up(298, 100)
    expect(pour.pour).not.toHaveBeenCalled()
    expect(screen.queryByTestId('carry-ghost')).toBeNull()
  })

  it('treats a press with no movement as a tap: no ghost, no pour', () => {
    const pour = setup()
    act(() => down())
    move(101, 101)
    expect(screen.queryByTestId('carry-ghost')).toBeNull()
    up(101, 101)
    expect(pour.pour).not.toHaveBeenCalled()
  })

  it('does not start in View only', () => {
    const pour = setup(false)
    act(() => down())
    move(298, 100)
    expect(screen.queryByTestId('carry-ghost')).toBeNull()
    up(298, 100)
    expect(pour.pour).not.toHaveBeenCalled()
  })
})
