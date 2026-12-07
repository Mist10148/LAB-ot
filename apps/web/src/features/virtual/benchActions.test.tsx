// The bench shows each lesson action as what it is: powder from a spoon, drops from a
// dropper, a pour from one cup into another, a balloon put on (nothing falls), a dish in
// the sun; a cloth over a filter cup and sand lying under the water; and only the
// vessels a source goes into are offered.
import '@/i18n'
import { render, screen } from '@testing-library/react'
import { liquidTable } from '@/features/bench/liquids'
import type { SourceAction } from '@/content/types'
import { Bench2D } from './Bench2D'
import type { BenchEvent, BenchSource } from './bench-shared'
import { vessel } from './fixtures.test-utils'

const table = liquidTable()
const event = (action: SourceAction, extra: Partial<BenchEvent> = {}): BenchEvent => ({
  vessel: 'A',
  source: 'src',
  addedMl: 5,
  action,
  state: 'water',
  volumeMl: 55,
  effects: [],
  timing: { delayMs: 0, durationMs: 700, settleMs: 0 },
  seq: 1,
  ...extra,
})

function show(src: Partial<BenchSource>, ev?: BenchEvent, vessels = [vessel('A'), vessel('B')]) {
  render(
    <Bench2D
      vessels={vessels}
      sources={[{ id: 'src', label: 'Source', item: 'spoon', liquid: table.get('sand'), ...src }]}
      onPour={() => ({ ok: true })}
      event={ev}
      stepId="s1"
    />,
  )
}

describe('bench actions (2D)', () => {
  it.each([
    ['spoon', 'powder', /^Spoon into Cup A$/],
    ['drop', 'drops', /^Add drops to Cup A$/],
    ['pour', 'stream', /^Pour into Cup A$/],
  ] as const)('%s: shows %s and names the button', (action, look, button) => {
    show({ action }, event(action))
    expect(screen.getByTestId('pour-stream')).toHaveAttribute('data-look', look)
    expect(screen.getByRole('button', { name: button })).toBeInTheDocument()
  })

  it('putting the balloon on shows nothing falling', () => {
    show({ action: 'attach', from: 'B', item: 'balloon' }, event('attach'))
    expect(screen.queryByTestId('pour-stream')).toBeNull()
    expect(screen.getByRole('button', { name: 'Put the balloon on Cup A' })).toBeInTheDocument()
    // A source made of a vessel's contents is not drawn as an item of its own.
    expect(screen.queryByTestId('bottle-src')).toBeNull()
  })

  it('the sun shows nothing falling and offers only its own vessel', () => {
    show({ action: 'sun', into: ['B'] }, event('sun', { vessel: 'B' }))
    expect(screen.queryByTestId('pour-stream')).toBeNull()
    expect(screen.getByRole('button', { name: 'Leave Cup B in the sun' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /A in the sun/ })).toBeNull()
  })

  it('draws a cloth over a filter cup and sand under the water', () => {
    show({}, undefined, [
      vessel('A', 'A', 'salt_water', {
        liquid: table.get('salt_water')!,
        sediment: { liquid: table.get('sand')!, ml: 5 },
      }),
      vessel('B', 'B', null, { cover: 'cloth' }),
    ])
    expect(screen.getByTestId('sediment-A')).toBeInTheDocument()
    expect(screen.getByTestId('cloth-B')).toBeInTheDocument()
  })
})
