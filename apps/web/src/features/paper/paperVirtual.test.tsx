// P5-14: Paper Mode is an optional pathway inside Virtual mode, only for lessons that
// explicitly support it, behind its feature flag, and only when the teacher's assignment
// allows Virtual. It opens inside the same Virtual session and never resets progress.
import 'fake-indexeddb/auto'
import { fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import '@/i18n'
import { getLesson, lessons } from '@/content'
import type { Mode } from '@/content/types'
import { createSession, emptyProgress } from '@/features/lesson/session'
import { lessonHasBench, showsBench } from '@/features/lesson/modes'
import { db, saveSession } from '@/lib/db'
import { flags } from '@/lib/flags'
import { PaperModePage } from '@/pages/PaperModePage'
import { legacyPaperRedirect, PAPER_LESSON_IDS, paperEligible, paperPath } from './lessons'
import { PaperEntry, VirtualPathChoice } from './PaperEntry'

const mixtures = getLesson('separating-mixtures')!
const circuits = getLesson('simple-circuits')!
const cabbage = getLesson('red-cabbage-ph')!
const owner = { groupName: 'G', classCode: '' }

beforeEach(async () => {
  await db.sessions.clear()
  await db.events.clear()
})

describe('paperEligible', () => {
  it('needs the feature flag (off by default)', () => {
    expect(flags.paperMode).toBe(false)
    expect(paperEligible(mixtures)).toBe(false)
    expect(paperEligible(mixtures, { enabled: true })).toBe(true)
  })

  it('needs explicit lesson support: only separating-mixtures for now', () => {
    expect(PAPER_LESSON_IDS).toEqual(['separating-mixtures'])
    const offered = lessons.filter((l) => paperEligible(l, { enabled: true })).map((l) => l.id)
    expect(offered).toEqual(['separating-mixtures'])
  })

  it('never for the circuits lesson, which keeps its circuit board', () => {
    expect(paperEligible(circuits, { enabled: true })).toBe(false)
  })

  it('needs a Virtual mode in the lesson', () => {
    expect(mixtures.modes).toContain('virtual')
    const noVirtual = { ...mixtures, modes: ['full_kit', 'improvised'] as Mode[] }
    expect(paperEligible(noVirtual, { enabled: true })).toBe(false)
  })

  it("respects the teacher's assignment", () => {
    expect(paperEligible(mixtures, { enabled: true, allowed: ['improvised'] })).toBe(false)
    expect(paperEligible(mixtures, { enabled: true, allowed: ['virtual'] })).toBe(true)
    expect(paperEligible(mixtures, { enabled: true, allowed: null })).toBe(true)
  })

  it('keeps old links working: they open the lesson with Paper picked', () => {
    expect(legacyPaperRedirect('separating-mixtures')).toBe('/lessons/separating-mixtures?paper=1')
    expect(paperPath('abc')).toBe('/play/abc/paper')
  })
})

describe('Virtual without a bench, and circuits unchanged', () => {
  it('separating-mixtures has its own simulated bench next to Paper Mode', () => {
    expect(lessonHasBench(mixtures)).toBe(true)
    const steps = mixtures.stages.flatMap((s) => s.steps)
    expect(showsBench('virtual', steps[0], steps, lessonHasBench(mixtures))).toBe(true)
    // A lesson with Virtual but nothing for the bench still shows none.
    const bare = { ...mixtures, virtual: undefined, colorGuide: undefined }
    expect(lessonHasBench(bare)).toBe(false)
  })

  it('lessons with a bench or circuit board keep it in Virtual', () => {
    expect(lessonHasBench(cabbage)).toBe(true)
    expect(lessonHasBench(circuits)).toBe(true)
    const steps = circuits.stages.flatMap((s) => s.steps)
    const circuitStep = steps.find((s) => s.bench?.circuit)!
    expect(showsBench('virtual', circuitStep, steps, lessonHasBench(circuits))).toBe(true)
    expect(circuits.modes).toEqual(['improvised', 'virtual'])
  })
})

describe('Paper Mode UI pieces', () => {
  it('the Virtual choice offers the screen or paper, described honestly', () => {
    let picked = false
    const { rerender } = render(
      <VirtualPathChoice paper={false} onChange={(p) => (picked = p)} hasBench={false} />,
    )
    expect(screen.getByRole('radio', { name: /On screen/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText(/has no simulated bench yet/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /Draw the setup on paper/ }))
    expect(picked).toBe(true)
    rerender(<VirtualPathChoice paper onChange={() => {}} hasBench />)
    expect(screen.getByText(/Use the simulated bench/)).toBeInTheDocument()
  })

  it('the entry in a Virtual session opens Paper Mode in the same session', () => {
    const router = createMemoryRouter([{ path: '/', element: <PaperEntry sessionId="s1" /> }], {
      initialEntries: ['/'],
    })
    render(<RouterProvider router={router} />)
    expect(screen.getByRole('link', { name: 'Open Paper Mode' })).toHaveAttribute(
      'href',
      '/play/s1/paper',
    )
  })
})

describe('PaperModePage inside a session', () => {
  function renderAt(path: string) {
    const router = createMemoryRouter(
      [
        { path: '/play/:sessionId/paper', element: <PaperModePage /> },
        { path: '/play/:sessionId', element: <p>Player</p> },
      ],
      { initialEntries: [path] },
    )
    render(<RouterProvider router={router} />)
    return router
  }

  it('keeps the setup sheet, scan, hand entry and checklist, and returns to the same session', async () => {
    const s = await createSession(mixtures, 'virtual', owner)
    renderAt(paperPath(s.id))
    expect(
      await screen.findByRole('link', { name: 'Open the printable setup sheet' }),
    ).toHaveAttribute('href', '/print?sheet=lab-setup')
    expect(screen.getByText(/draw Cup A pouring into the funnel lined with cloth/)).toBeVisible()
    // The AR overlay is described as planned, not offered.
    expect(screen.getByText(/planned and not available yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to the lesson/ })).toHaveAttribute(
      'href',
      `/play/${s.id}`,
    )
    // No AI service in this build: hand entry and the checklist only, nothing is sent.
    expect(screen.queryByRole('button', { name: 'Send for AI analysis' })).toBeNull()
    expect(screen.getByText(/nothing is sent unless you choose AI analysis/)).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Show the setup checklist' })[0])
    expect(screen.getByRole('heading', { name: 'Setup checklist' })).toHaveFocus()
    expect(screen.getByRole('link', { name: 'Continue the lesson steps' })).toHaveAttribute(
      'href',
      `/play/${s.id}`,
    )
    // Opening Paper Mode created no session and left progress alone.
    expect(await db.sessions.count()).toBe(1)
    expect((await db.sessions.get(s.id))?.state).toEqual(s.state)
  })

  it('a physical-mode session goes back to its lesson instead of a broken page', async () => {
    const s = await createSession(mixtures, 'improvised', owner)
    const router = renderAt(paperPath(s.id))
    expect(await screen.findByText('Player')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/play/${s.id}`)
  })

  it('a Virtual session of a lesson without Paper Mode goes back too (circuits)', async () => {
    const s = await createSession(circuits, 'virtual', owner)
    renderAt(paperPath(s.id))
    expect(await screen.findByText('Player')).toBeInTheDocument()
  })

  it('an older saved session still opens', async () => {
    await saveSession({
      id: 'old',
      lessonId: mixtures.id,
      mode: 'virtual',
      groupName: 'G',
      classCode: null,
      status: 'in_progress',
      currentStepId: 'prep-cups',
      flag: null,
      startedAt: 1,
      updatedAt: 1,
      completedAt: null,
      state: { ...emptyProgress(), stepIndex: 3 },
      score: null,
    } as Parameters<typeof saveSession>[0])
    renderAt(paperPath('old'))
    expect(await screen.findByRole('link', { name: /Back to the lesson/ })).toHaveAttribute(
      'href',
      '/play/old',
    )
    expect((await db.sessions.get('old'))?.state).toMatchObject({ stepIndex: 3 })
  })

  it('an unknown session shows not found', async () => {
    renderAt(paperPath('nope'))
    expect(await screen.findByRole('heading')).toBeInTheDocument()
    expect(screen.queryByText('Paper Mode (preview)')).toBeNull()
  })
})
