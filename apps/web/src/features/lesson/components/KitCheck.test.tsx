// P5-10: the Full Kit check screen, and no virtual fill in Full Kit's materials panel.
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { getLesson } from '@/content'
import type { Mode } from '@/content/types'
import { kitStatus } from '../kitGate'
import { KitCheck } from './KitCheck'
import { MaterialsPanel } from './MaterialsPanel'

const lesson = getLesson('separating-mixtures')!
const required = lesson.materials.filter((m) => m.required).map((m) => m.id)

function renderKit(confirmed: string[], otherModes: Mode[] = ['improvised']) {
  const h = {
    onToggle: vi.fn(),
    onAcceptSeen: vi.fn(),
    onStart: vi.fn(),
    onSwitch: vi.fn(),
  }
  render(
    <MemoryRouter>
      <KitCheck
        lesson={lesson}
        status={kitStatus(lesson, confirmed, {
          cups: { count: 2, source: 'detected' },
        })}
        scanning={false}
        cameraAvailable
        otherModes={otherModes}
        onScan={() => {}}
        onStopScan={() => {}}
        {...h}
      />
    </MemoryRouter>,
  )
  return h
}

describe('KitCheck', () => {
  it('blocks the start and names each missing item with its quantity', () => {
    renderKit([])
    expect(screen.getByRole('button', { name: 'Start the lesson' })).toBeDisabled()
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Still to confirm:')
    expect(status).toHaveTextContent('Clean sand (1 teaspoon): 1 needed, not confirmed yet.')
    expect(status).toHaveTextContent(/the camera missed it or counted too few, tick it/)
    expect(status).not.toHaveTextContent(/Funnel/) // optional
    expect(status).not.toHaveTextContent(/virtual/i)
  })

  it('says when the camera saw fewer than the lesson needs', () => {
    render(
      <MemoryRouter>
        <KitCheck
          lesson={lesson}
          status={kitStatus(lesson, [], { cups: { count: 1, source: 'detected' } })}
          scanning={false}
          cameraAvailable
          otherModes={[]}
          onToggle={() => {}}
          onAcceptSeen={() => {}}
          onScan={() => {}}
          onStopScan={() => {}}
          onStart={() => {}}
          onSwitch={() => {}}
        />
      </MemoryRouter>,
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      /Two clear cups.*: 2 needed, but the camera sees only 1\./,
    )
  })

  it('offers only the modes it is given, and switching keeps the session', () => {
    const h = renderKit([], ['improvised'])
    expect(
      screen.getByText(/Switching keeps this lesson and your group’s progress/),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Improvised' }))
    expect(h.onSwitch).toHaveBeenCalledWith('improvised')
    expect(screen.queryByRole('button', { name: 'Switch to Virtual' })).not.toBeInTheDocument()
  })

  it('keeps the group at the check with next steps when no other mode is possible', () => {
    renderKit([], [])
    expect(screen.queryByRole('button', { name: /Switch to/ })).not.toBeInTheDocument()
    expect(
      screen.getByText('There is no other mode you can use for this lesson here.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/ask your teacher about the plan for this lesson/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the kit guide' })).toHaveAttribute(
      'href',
      '/lessons/separating-mixtures/kit',
    )
    expect(screen.getByRole('button', { name: 'Start the lesson' })).toBeDisabled()
  })

  it('confirms by checklist tick or by accepting the camera suggestion', () => {
    const h = renderKit([])
    fireEvent.click(screen.getByRole('checkbox', { name: /Clean sand/ }))
    expect(h.onToggle).toHaveBeenCalledWith('sand', true)
    expect(screen.getByText('The camera sees 2.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Yes, we have these.*Two clear cups/ }))
    expect(h.onAcceptSeen).toHaveBeenCalledWith('cups')
  })

  it('lets the group start once every needed item is confirmed', () => {
    const h = renderKit(required)
    expect(screen.getByText(/Every needed item is confirmed/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Switch to/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Start the lesson' }))
    expect(h.onStart).toHaveBeenCalledTimes(1)
  })
})

describe('MaterialsPanel in Full Kit', () => {
  it('offers no "Add virtual" when no virtual handler is given', () => {
    render(
      <MaterialsPanel
        lesson={lesson}
        materialIds={['cups', 'funnel']}
        states={{ cups: { count: 0, source: 'none' }, funnel: { count: 0, source: 'none' } }}
        onHaveIt={() => {}}
      />,
    )
    expect(screen.getAllByRole('button', { name: 'We have it' })).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /Add virtual/ })).not.toBeInTheDocument()
  })
})
