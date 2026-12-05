// "Not right" is offered only for items the camera matched, never for items the group
// confirmed by hand or added virtually.
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { getLesson } from '@/content'
import { MaterialsPanel } from './MaterialsPanel'

const lesson = getLesson('separating-mixtures')!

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
          funnel: { count: 1, source: 'virtual' },
        }}
        onHaveIt={() => {}}
        onVirtual={() => {}}
        onNotRight={onNotRight}
      />,
    )
    const buttons = screen.getAllByRole('button', { name: /^Not right/ })
    expect(buttons).toHaveLength(1)
    expect(buttons[0]).toHaveAccessibleName(/Not right: Two clear cups/)
    fireEvent.click(buttons[0])
    expect(onNotRight).toHaveBeenCalledWith('cups')
  })
})
