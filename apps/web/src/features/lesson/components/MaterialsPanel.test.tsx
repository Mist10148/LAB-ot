// "Not right" is offered only for items the camera matched, never for items the group
// confirmed by hand. Physical modes never offer a virtual stand-in (P5-13); Improvised
// offers documented substitutes instead.
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { catalogById, getLesson, hazardsFile, materialById } from '@/content'
import { substituteOptions } from '../substitutes'
import { MaterialsPanel } from './MaterialsPanel'

const lesson = getLesson('separating-mixtures')!
const data = { materials: materialById, catalog: catalogById, hazards: hazardsFile }

describe('MaterialsPanel', () => {
  it('lets the group reject a camera match', () => {
    const onNotRight = vi.fn()
    render(
      <MaterialsPanel
        lesson={lesson}
        materialIds={['cups', 'cloth', 'funnel']}
        states={{
          cups: { count: 2, source: 'detected' },
          cloth: { count: 1, source: 'manual' },
          funnel: { count: 1, source: 'manual' },
        }}
        onHaveIt={() => {}}
        onNotRight={onNotRight}
      />,
    )
    const buttons = screen.getAllByRole('button', { name: /^Not right/ })
    expect(buttons).toHaveLength(1)
    expect(buttons[0]).toHaveAccessibleName(/Not right: Two clear cups/)
    fireEvent.click(buttons[0])
    expect(onNotRight).toHaveBeenCalledWith('cups')
  })

  it('Full Kit: a missing item offers only "We have it", no virtual or substitute', () => {
    const { container } = render(
      <MaterialsPanel
        lesson={lesson}
        materialIds={['cups']}
        states={{ cups: { count: 0, source: 'none' } }}
        onHaveIt={() => {}}
      />,
    )
    expect(screen.getByRole('button', { name: 'We have it' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /virtual/i })).toBeNull()
    expect(screen.queryByText(/virtual/i)).toBeNull()
    expect(container.querySelector('[data-substitutes]')).toBeNull()
  })

  it('Improvised: a missing item offers documented substitutes, never a virtual one', () => {
    const onAccept = vi.fn()
    render(
      <MaterialsPanel
        lesson={lesson}
        materialIds={['cups']}
        states={{ cups: { count: 0, source: 'none' } }}
        onHaveIt={() => {}}
        substitutesFor={(id) => substituteOptions(lesson, id, data)}
        onAcceptSubstitute={onAccept}
      />,
    )
    expect(screen.queryByRole('button', { name: /virtual/i })).toBeNull()
    fireEvent.click(screen.getByText(/Use a substitute for Two clear cups/))
    expect(screen.getByText('Substitute')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Use Plastic bottle/ }))
    expect(onAccept).toHaveBeenCalledWith('cups', 'bottle')
  })

  it('Improvised: an accepted substitute is tagged and can be undone', () => {
    const onClear = vi.fn()
    render(
      <MaterialsPanel
        lesson={lesson}
        materialIds={['cups']}
        states={{ cups: { count: 2, source: 'substitute' } }}
        onHaveIt={() => {}}
        substituteNames={{ cups: 'Plastic bottle' }}
        substitutesFor={() => []}
        onAcceptSubstitute={() => {}}
        onClearSubstitute={onClear}
      />,
    )
    expect(screen.getByText('Substitute: Plastic bottle')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Don’t use this substitute/ }))
    expect(onClear).toHaveBeenCalledWith('cups')
  })
})
