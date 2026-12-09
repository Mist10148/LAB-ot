// P5-10: the Full Kit check screen, and no virtual fill in Full Kit's materials panel.
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { catalogById, getLesson, hazardsFile, materialById } from '@/content'
import type { Mode } from '@/content/types'
import { kitStatus } from '../kitGate'
import { substituteOptions } from '../substitutes'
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
    expect(screen.getByRole('button', { name: 'Begin experiment' })).toBeDisabled()
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Still to confirm:')
    expect(status).toHaveTextContent('Clean sand ×1')
    expect(screen.getByText(/the camera missed it or counted too few, tick it/)).toBeInTheDocument()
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
      /Two clear cups \(camera sees 1 of 2\)/,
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
    expect(screen.getByRole('button', { name: 'Begin experiment' })).toBeDisabled()
  })

  it('confirms by checklist tick or by accepting the camera suggestion', () => {
    const h = renderKit([])
    fireEvent.click(screen.getByRole('checkbox', { name: /Clean sand/ }))
    expect(h.onToggle).toHaveBeenCalledWith('sand', true)
    expect(screen.getByText('The camera sees 2.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Yes, we have these.*Two clear cups/ }))
    expect(h.onAcceptSeen).toHaveBeenCalledWith('cups')
  })

  it('counts a multi-piece item one by one and confirms it only at the full count', () => {
    const h = renderKit([])
    const more = screen.getByRole('button', { name: 'One more: Two clear cups' })
    fireEvent.click(more)
    expect(screen.getByText('1 of 2 pieces')).toBeInTheDocument()
    expect(h.onToggle).not.toHaveBeenCalled()
    fireEvent.click(more)
    expect(h.onToggle).toHaveBeenCalledWith('cups', true)
  })

  it('collapses optional equipment and keeps it out of the readiness count', () => {
    renderKit([])
    expect(screen.getByText('Optional equipment').closest('details')).not.toHaveAttribute('open')
    expect(screen.getByRole('progressbar', { name: 'Lab readiness' })).toHaveAttribute(
      'aria-valuemax',
      String(required.length),
    )
  })

  it('lets the group start once every needed item is confirmed', () => {
    const h = renderKit(required)
    expect(screen.getByText(/Every needed item is confirmed/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Switch to/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Begin experiment' }))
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

describe('KitCheck in Improvised', () => {
  const data = { materials: materialById, catalog: catalogById, hazards: hazardsFile }
  function renderPrep(
    substitutes: Record<string, string> = {},
    camera = {},
    otherModes: Mode[] = [],
  ) {
    const h = {
      onAcceptSubstitute: vi.fn(),
      onClearSubstitute: vi.fn(),
      onReject: vi.fn(),
      onSwitch: vi.fn(),
    }
    render(
      <MemoryRouter>
        <KitCheck
          lesson={lesson}
          status={kitStatus(lesson, [], camera, substitutes)}
          scanning={false}
          cameraAvailable
          otherModes={otherModes}
          onToggle={() => {}}
          onAcceptSeen={() => {}}
          onScan={() => {}}
          onStopScan={() => {}}
          onStart={() => {}}
          variant="improvised"
          substitutesFor={(id) => substituteOptions(lesson, id, data)}
          {...h}
        />
      </MemoryRouter>,
    )
    return h
  }

  it('asks what the group has and offers documented substitutes with their role', () => {
    const h = renderPrep()
    expect(screen.getByRole('heading', { name: 'Prepare your lab.' })).toBeInTheDocument()
    expect(
      screen.getByText(/No Two clear cups.*Substitutes this lesson allows/),
    ).toBeInTheDocument()
    expect(screen.getByText('Plastic bottle')).toBeInTheDocument()
    expect(screen.getAllByText('Substitute').length).toBeGreaterThan(0)
    expect(screen.getByText(/Used as: Two clear cups.*\(×2\)\./)).toBeInTheDocument()
    expect(screen.getAllByText(/Follow the lesson’s safety notes/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Use Plastic bottle instead' }))
    expect(h.onAcceptSubstitute).toHaveBeenCalledWith('cups', 'bottle')
  })

  it('says plainly when a material has no approved substitute', () => {
    renderPrep()
    expect(
      screen.getByText(
        'Clean sand (1 teaspoon) has no approved substitute for this lesson. Your group needs the item itself to start.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Begin experiment' })).toBeDisabled()
  })

  it('shows an accepted substitute as a substitute, with undo', () => {
    const h = renderPrep({ cups: 'bottle' })
    expect(
      screen.getByText(/Using Plastic bottle as a substitute for Two clear cups.*\(×2\)\./),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Don’t use this substitute/ }))
    expect(h.onClearSubstitute).toHaveBeenCalledWith('cups')
  })

  it('lets the group reject a wrong camera guess', () => {
    const h = renderPrep({}, { salt: { count: 1, source: 'detected' } })
    expect(screen.getByText('The camera sees 1.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Not right.*Table salt/ }))
    expect(h.onReject).toHaveBeenCalledWith('salt')
  })

  it('offers Virtual only when it is given as an allowed mode', () => {
    renderPrep({}, {}, ['virtual'])
    expect(screen.getByRole('button', { name: 'Switch to Virtual' })).toBeInTheDocument()
  })
})

describe('KitCheck scan routes (P8-208 to P8-210)', () => {
  it('marks items the camera cannot see as "tick it by hand" and liquids as "say what is in it"', () => {
    renderKit([])
    const rows = document.querySelectorAll('[data-scan-route]')
    const routes = [...rows].map((r) => r.getAttribute('data-scan-route'))
    expect(routes).toContain('hand') // the cloth
    expect(routes).toContain('contents') // sand, salt, water
    expect(screen.getAllByText(/Tick it by hand/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/say what's in it/).length).toBeGreaterThan(0)
  })

  it('shows no route hints without a camera', () => {
    render(
      <MemoryRouter>
        <KitCheck
          lesson={lesson}
          status={kitStatus(lesson, [])}
          scanning={false}
          cameraAvailable={false}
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
    expect(document.querySelector('[data-scan-route]')).toBeNull()
  })

  it('keeps the adult note on a confirmed chemical (iodine)', () => {
    const starch = getLesson('starch-iodine-test')!
    const iodine = starch.materials.find((m) => m.materialIds.includes('povidone_iodine'))!.id
    render(
      <MemoryRouter>
        <KitCheck
          lesson={starch}
          status={kitStatus(starch, [iodine])}
          scanning={false}
          cameraAvailable
          otherModes={[]}
          onToggle={() => {}}
          onAcceptSeen={() => {}}
          onScan={() => {}}
          onStopScan={() => {}}
          onStart={() => {}}
          onSwitch={() => {}}
          variant="improvised"
        />
      </MemoryRouter>,
    )
    expect(document.querySelector('[data-needs-adult]')).toHaveTextContent(/chemical/)
  })
})
