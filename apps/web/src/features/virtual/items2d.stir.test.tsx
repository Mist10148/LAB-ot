// P8-256: stirring shows a spoon in the cup; reduced motion keeps it as a still spoon.
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Item2D } from './items2d'

const timing = { delayMs: 0, durationMs: 2500, settleMs: 0 }

function draw(effects: string[], still: boolean, seq?: number) {
  return render(
    <svg>
      <Item2D
        item="cup"
        scale={2}
        liquid={null}
        volumeMl={100}
        effects={effects}
        timing={timing}
        seq={seq}
        still={still}
      />
    </svg>,
  )
}

describe('stirring on the bench (P8-256)', () => {
  it('draws a still spoon when motion is reduced', () => {
    draw(['stir'], true, 1)
    expect(screen.getByTestId('stir-still')).toBeInTheDocument()
    expect(screen.queryByTestId('stir')).toBeNull()
  })

  it('sweeps a spoon while the event runs', async () => {
    draw(['stir'], false, 1)
    await waitFor(() => expect(screen.getByTestId('stir')).toBeInTheDocument())
  })

  it('draws no spoon for other events, or before any event', () => {
    draw(['bubbles'], true, 1)
    expect(screen.queryByTestId('stir-still')).toBeNull()
    expect(screen.queryByTestId('stir')).toBeNull()
  })

  it('draws none without an event even when the effect name is present', () => {
    draw(['stir'], true, undefined)
    expect(screen.queryByTestId('stir-still')).toBeNull()
  })
})
