// P7-29: the sun on the dish shows rising vapour; reduced motion keeps a still picture.
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Item2D } from './items2d'

const timing = { delayMs: 0, durationMs: 1000, settleMs: 0 }

function draw(effects: string[], still: boolean, seq?: number) {
  return render(
    <svg>
      <Item2D
        item="dish"
        scale={2}
        liquid={null}
        volumeMl={0}
        effects={effects}
        timing={timing}
        seq={seq}
        still={still}
      />
    </svg>,
  )
}

describe('evaporating on the bench (P7-29)', () => {
  it('draws a still picture of vapour when motion is reduced', () => {
    draw(['evaporate'], true, 1)
    expect(screen.getByTestId('vapor-still')).toBeInTheDocument()
  })

  it('draws no vapour for other events, or before any event', () => {
    draw(['bubbles'], true, 1)
    expect(screen.queryByTestId('vapor-still')).toBeNull()
    expect(screen.queryByTestId('vapor')).toBeNull()
  })

  it('draws none without an event even when the effect name is present', () => {
    draw(['evaporate'], true, undefined)
    expect(screen.queryByTestId('vapor-still')).toBeNull()
  })
})
