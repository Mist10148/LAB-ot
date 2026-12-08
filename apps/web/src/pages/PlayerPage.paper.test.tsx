// P7-21: Paper Mode runs inside the lesson player. At do-filter and do-evaporate of a
// Virtual separating-mixtures session the group is guided to draw that step's setup, with
// the on-screen bench one tap away; every other step, mode and lesson is unchanged, and
// the session and step stay the same whichever way the group does the step.
import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { flattenSteps, getLesson } from '@/content'
import type { Mode } from '@/content/types'
import type { Assignment } from '@/features/classroom/api'
import { useClassroom } from '@/features/classroom/store'
import { createSession, emptyProgress, type PlayerProgress } from '@/features/lesson/session'
import { evaporateSetup, filterClothOnly, filterWithFunnel } from '@/features/paper/setupFixtures'
import { withPaperCheck } from '@/features/paper/stepResult'
import { initialContents, pour, virtualSetup } from '@/features/rules/reactions'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { db, saveSession } from '@/lib/db'
import { flags } from '@/lib/flags'

/** The mocked flags object, writable here so one test can switch Paper Mode off. */
const testFlags = flags as { -readonly [K in keyof typeof flags]: (typeof flags)[K] }

vi.mock('@/lib/flags', async (orig) => {
  const real = await orig<typeof import('@/lib/flags')>()
  return { flags: { ...real.flags, paperMode: true } }
})
// The bench itself has its own tests; here it only has to be there or not.
vi.mock('@/features/virtual/Bench', () => ({
  Bench: ({ stepId }: { stepId: string }) => <div data-testid="bench">{stepId}</div>,
}))

const mixtures = getLesson('separating-mixtures')!
const steps = flattenSteps(mixtures)
const indexOf = (id: string) => steps.findIndex((s) => s.id === id)

let PlayerPage: typeof import('./PlayerPage').PlayerPage
beforeAll(async () => {
  // The paper panel is dropped from builds without the flag, so turn it on before loading.
  vi.stubEnv('VITE_FEATURE_PAPER_MODE', 'true')
  PlayerPage = (await import('./PlayerPage')).PlayerPage
})
afterAll(() => vi.unstubAllEnvs())

beforeEach(async () => {
  await db.sessions.clear()
  await db.events.clear()
  testFlags.paperMode = true
  useClassroom.setState({ assignments: [], classId: null })
})

async function sessionAt(
  stepId: string,
  opts: { mode?: Mode; assignmentId?: string; progress?: Partial<PlayerProgress> } = {},
) {
  const s = await createSession(mixtures, opts.mode ?? 'virtual', {
    groupName: 'G',
    classCode: '',
    assignmentId: opts.assignmentId,
  })
  const state: PlayerProgress = {
    ...emptyProgress(),
    ...(s.state as PlayerProgress),
    stepIndex: indexOf(stepId),
    kitReady: true,
    ...opts.progress,
  }
  await saveSession({ ...s, state })
  return s.id
}

function open(id: string) {
  const router = createMemoryRouter([{ path: '/play/:sessionId', element: <PlayerPage /> }], {
    initialEntries: [`/play/${id}`],
  })
  render(<RouterProvider router={router} />)
  return router
}

const saved = async (id: string) => (await db.sessions.get(id))!.state as PlayerProgress

describe('Paper Mode in the lesson player', () => {
  it('guides the group to draw the filtering setup at do-filter', async () => {
    open(await sessionAt('do-filter'))
    const choice = await screen.findByRole('radiogroup', {
      name: "How will you do this step's setup?",
    })
    expect(choice).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Draw it on paper/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(
      await screen.findByRole('heading', { name: "Draw this step's setup" }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Draw Cup A pouring into the cloth/)).toBeInTheDocument()
    // The sheet opens in a new tab so the lesson stays on this step.
    expect(screen.getByRole('link', { name: 'Open the printable setup sheet' })).toHaveAttribute(
      'target',
      '_blank',
    )
    // The step decides the setup: no "which step did you draw?" question.
    expect(screen.queryByText(/Which step does your drawing show/)).toBeNull()
    expect(screen.queryByTestId('bench')).toBeNull()
  })

  it('guides the evaporating setup at do-evaporate', async () => {
    open(await sessionAt('do-evaporate'))
    expect(
      await screen.findByText(/a little of the filtered liquid into the shallow dish/),
    ).toBeInTheDocument()
  })

  it('switches to the on-screen bench and back without leaving the step or session', async () => {
    const id = await sessionAt('do-filter')
    open(id)
    fireEvent.click(await screen.findByRole('radio', { name: /Use the on-screen bench/ }))
    expect(await screen.findByTestId('bench')).toHaveTextContent('do-filter')
    expect(screen.queryByRole('heading', { name: "Draw this step's setup" })).toBeNull()
    await waitFor(async () => expect((await saved(id)).paper?.['do-filter']?.use).toBe('bench'))
    expect((await saved(id)).stepIndex).toBe(indexOf('do-filter'))

    // Retry on paper: the panel comes back on the same step.
    fireEvent.click(screen.getByRole('radio', { name: /Draw it on paper/ }))
    expect(
      await screen.findByRole('heading', { name: "Draw this step's setup" }),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('bench')).toBeNull()
    await waitFor(async () => expect((await saved(id)).paper?.['do-filter']?.use).toBe('paper'))
    expect(await db.sessions.count()).toBe(1)
  })

  it('the panel’s own fallback also goes to the bench', async () => {
    const id = await sessionAt('do-filter')
    open(id)
    const fallbacks = await screen.findAllByRole('button', {
      name: 'Use the on-screen bench instead',
    })
    fireEvent.click(fallbacks[0])
    expect(await screen.findByTestId('bench')).toBeInTheDocument()
  })

  it('a reopened session keeps the bench choice and the passed check for that step only', async () => {
    const paper = {
      'do-filter': {
        use: 'bench' as const,
        stage: 'filter',
        passed: true,
        setup: filterWithFunnel(),
      },
    }
    const id = await sessionAt('do-filter', { progress: { paper } })
    open(id)
    expect(await screen.findByTestId('bench')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /Draw it on paper/ }))
    expect(await screen.findByText(/passed the setup check/)).toBeInTheDocument()

    // The filtering result does not show (or count) at the evaporating step.
    const next = await sessionAt('do-evaporate', { progress: { paper } })
    open(next)
    expect(
      await screen.findAllByRole('heading', { name: "Draw this step's setup" }),
    ).not.toHaveLength(0)
    expect(screen.getAllByText(/passed the setup check/)).toHaveLength(1)
  })

  it('on paper, Check my step waits for a passing setup and the self-report is not offered (P7-25)', async () => {
    open(await sessionAt('do-filter'))
    expect(await screen.findByText(/Check your drawn setup first/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check my step' })).toBeDisabled()
    // The step's self-report is answered by the setup check, not ticked by hand.
    expect(screen.queryByText(/Cup B has clear water/)).toBeNull()
  })

  it('a saved passing setup opens Check my step again after a reload (P7-25)', async () => {
    const paper = {
      'do-filter': {
        use: 'paper' as const,
        stage: 'filter',
        passed: true,
        setup: filterWithFunnel(),
      },
    }
    open(await sessionAt('do-filter', { progress: { paper, acknowledged: ['eyes'] } }))
    expect(await screen.findByText(/passed the setup check/)).toBeInTheDocument()
    expect(screen.queryByText(/Check your drawn setup first/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Check my step' })).toBeEnabled()
  })

  it('on the bench, the step keeps its normal self-report (P7-25)', async () => {
    const paper = { 'do-filter': { use: 'bench' as const } }
    open(await sessionAt('do-filter', { progress: { paper } }))
    expect(await screen.findByText(/Cup B has clear water/)).toBeInTheDocument()
    expect(screen.queryByText(/Check your drawn setup first/)).toBeNull()
  })

  it('every other step keeps the regular Virtual bench', async () => {
    open(await sessionAt('do-settle'))
    expect(await screen.findByTestId('bench')).toHaveTextContent('do-settle')
    expect(
      screen.queryByRole('radiogroup', { name: "How will you do this step's setup?" }),
    ).toBeNull()
  })

  it('is not offered with the flag off', async () => {
    testFlags.paperMode = false
    open(await sessionAt('do-filter'))
    expect(await screen.findByTestId('bench')).toBeInTheDocument()
    expect(
      screen.queryByRole('radiogroup', { name: "How will you do this step's setup?" }),
    ).toBeNull()
  })

  it("respects the teacher's assignment", async () => {
    const assignment: Assignment = {
      id: 'a1',
      classId: 'c1',
      lessonId: mixtures.id,
      allowedModes: ['improvised'],
      aiLanguage: 'en' as Assignment['aiLanguage'],
      hintLevel: 'guided' as Assignment['hintLevel'],
      allowVoice: true,
      opensAt: null,
      closesAt: null,
    }
    useClassroom.setState({ assignments: [assignment], classId: null })
    open(await sessionAt('do-filter', { assignmentId: 'a1' }))
    expect(await screen.findByTestId('bench')).toBeInTheDocument()
    expect(
      screen.queryByRole('radiogroup', { name: "How will you do this step's setup?" }),
    ).toBeNull()
  })

  it('is never offered in a physical mode', async () => {
    open(await sessionAt('do-filter', { mode: 'improvised' }))
    expect(await screen.findByText(/Decant through the cloth/)).toBeInTheDocument()
    expect(
      screen.queryByRole('radiogroup', { name: "How will you do this step's setup?" }),
    ).toBeNull()
    expect(screen.queryByRole('heading', { name: "Draw this step's setup" })).toBeNull()
  })
})

describe('a passed drawing on the bench (P7-29)', () => {
  const step = (id: string) => steps.find((s) => s.id === id)!
  /** The bench after the mixing step, as the engine leaves it. */
  function mixedBench() {
    const setup = virtualSetup(mixtures)
    let contents = initialContents(setup)
    for (const source of ['water', 'sand', 'salt']) {
      const out = pour(
        setup,
        contents,
        { source, vessel: 'cupA' },
        (item) => CATALOG[item as ItemId].capacityMl,
      )
      if (out.ok) contents = out.contents
    }
    return contents
  }

  it('offers to show the step on the bench only after the drawing passed, then plays it', async () => {
    const paper = withPaperCheck(
      emptyProgress(),
      mixtures,
      step('do-filter'),
      filterWithFunnel(),
    )!.paper
    const id = await sessionAt('do-filter', { progress: { paper, bench: mixedBench() } })
    open(id)
    fireEvent.click(await screen.findByRole('button', { name: 'Show it on the bench' }))
    expect(await screen.findByTestId('bench')).toHaveTextContent('do-filter')
    expect(screen.getByText(/does not follow where you drew things/)).toBeInTheDocument()
    // The reaction engine did the pour: the salt water went through to Cup B.
    await waitFor(async () =>
      expect((await saved(id)).bench?.cupB).toMatchObject({ state: 'salt_water' }),
    )
  })

  it('shows neither the replay nor the bench while the drawing has not passed', async () => {
    const bad = filterClothOnly()
    bad.relations = bad.relations.filter((r) => r.type !== 'flow')
    const paper = withPaperCheck(emptyProgress(), mixtures, step('do-filter'), bad)!.paper
    open(await sessionAt('do-filter', { progress: { paper } }))
    await screen.findByRole('heading', { name: "Draw this step's setup" })
    expect(screen.queryByRole('button', { name: 'Show it on the bench' })).toBeNull()
    expect(screen.queryByTestId('bench')).toBeNull()
  })

  it("a filtering drawing never starts the evaporating step's replay", async () => {
    const paper = withPaperCheck(
      emptyProgress(),
      mixtures,
      step('do-filter'),
      filterWithFunnel(),
    )!.paper
    open(await sessionAt('do-evaporate', { progress: { paper } }))
    await screen.findByRole('heading', { name: "Draw this step's setup" })
    expect(screen.queryByRole('button', { name: 'Show it on the bench' })).toBeNull()
  })

  it('plays the dish and the sun for a passed evaporating drawing', async () => {
    const paper = withPaperCheck(
      emptyProgress(),
      mixtures,
      step('do-evaporate'),
      evaporateSetup(),
    )!.paper
    open(await sessionAt('do-evaporate', { progress: { paper } }))
    expect(await screen.findByRole('button', { name: 'Show it on the bench' })).toBeEnabled()
  })
})
