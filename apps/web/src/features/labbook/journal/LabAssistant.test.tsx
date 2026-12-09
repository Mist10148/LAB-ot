import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import i18n from '@/i18n'
import type { JournalPage } from './journal'
import { LabAssistant, labFailureKey, pageForQuestion, suggestions } from './LabAssistant'
import { useLabNotes } from './notes'

const askLabBook = vi.fn()
vi.mock('@/features/ai/client', async (orig) => ({
  ...(await orig<typeof import('@/features/ai/client')>()),
  askLabBook: (...a: unknown[]) => askLabBook(...a),
}))

const t = i18n.getFixedT('en')
const page = (p: Partial<JournalPage> & Pick<JournalPage, 'id' | 'section'>): JournalPage => ({
  key: `${p.section}:${p.id}`,
  title: p.id,
  found: true,
  at: 1,
  how: [],
  usedIn: [],
  saw: [],
  about: null,
  safety: [],
  fact: null,
  hint: null,
  icon: {},
  words: '',
  ...p,
})
const PAGES = [
  page({ id: 'vinegar', section: 'materials', title: 'Vinegar', saw: ['Pink-red'] }),
  page({ id: 'bleach', section: 'materials', title: 'Bleach', safety: ['Never mix.'] }),
  page({ id: 'red-cabbage-ph', section: 'lessons', title: 'Red Cabbage' }),
]

describe('suggested questions (P8-309)', () => {
  it('come from the group’s own found pages', () => {
    expect(suggestions(PAGES, t).map((s) => s.text)).toEqual([
      'What did I learn in Red Cabbage?',
      'What did I see with Vinegar?',
      'What must I never mix with Bleach?',
    ])
  })
  it('fall back to a general question on an empty book', () => {
    expect(suggestions([], t)).toEqual([{ text: 'What should I try first?', page: 'general' }])
  })
  it('keep an answer on the page the question names', () => {
    expect(pageForQuestion(PAGES, 'why did vinegar turn pink?')).toBe('materials:vinegar')
    expect(pageForQuestion(PAGES, 'what is an acid?')).toBe('general')
  })
})

describe('labFailureKey (P8-310)', () => {
  it('has a Lab Book note for every reason, in both languages', async () => {
    const { ensureLocale } = await import('@/i18n')
    await ensureLocale('fil')
    const reasons = [
      'not_configured',
      'offline',
      'rate_limited',
      'solo_limit',
      'unauthorized',
      'setup',
      'unreachable',
      'ai_off',
      'timeout',
      'http',
      'provider',
      'empty',
    ] as const
    for (const r of reasons)
      for (const lng of ['en', 'fil'])
        expect(i18n.exists(labFailureKey(r), { lng }), `${r} ${lng}`).toBe(true)
    expect(labFailureKey('http')).toBe('labAssistant.fail.other')
  })
})

describe('LabAssistant', () => {
  beforeEach(() => {
    askLabBook.mockReset()
    useLabNotes.setState({ notes: {} })
    void i18n.changeLanguage('en')
  })
  afterEach(() => vi.useRealTimers())

  const show = () =>
    render(
      <LabAssistant
        open
        onClose={() => undefined}
        pages={PAGES}
        reflections={['Team Mango saw pink']}
        privateWords={['Team Mango']}
      />,
    )

  it('shows exactly what will be sent before the first question, without private words', () => {
    show()
    expect(screen.getByText('The assistant will see:')).toBeTruthy()
    const ctx = screen.getByTestId('lab-assistant-context').textContent ?? ''
    expect(ctx).toContain('Vinegar.')
    expect(ctx).not.toContain('Mango')
    expect(askLabBook).not.toHaveBeenCalled()
  })

  it('asks with that context, filters the answer, and keeps it as a note on its page', async () => {
    askLabBook.mockImplementation(async (_p, onText: (s: string) => void) => {
      onText('It turned **pink-red**.')
      return 'It turned **pink-red**.'
    })
    show()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'What did I see with Vinegar?' }))
    })
    const sent = askLabBook.mock.calls[0][0]
    expect(sent.question).toBe('What did I see with Vinegar?')
    expect(sent.context).toBe(screen.getByTestId('lab-assistant-context').textContent)
    expect(screen.getByText('pink-red')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Keep as a note to self' }))
    expect(useLabNotes.getState().notes['materials:vinegar'][0]).toMatchObject({
      question: 'What did I see with Vinegar?',
      text: 'It turned **pink-red**.',
    })
    expect(screen.getByRole('button', { name: 'Kept on its page' })).toHaveProperty(
      'disabled',
      true,
    )
  })

  it('replaces an unsafe answer with the safe message', async () => {
    askLabBook.mockResolvedValue('Mix bleach and vinegar to see the gas.')
    show()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'What did I see with Vinegar?' }))
    })
    expect(screen.queryByText(/Mix bleach and vinegar/)).toBeNull()
  })

  it('says why in one line when it cannot answer, with no retry loop', async () => {
    const { TutorUnavailableError } = await import('@/features/ai/client')
    askLabBook.mockRejectedValue(new TutorUnavailableError('offline'))
    show()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'What did I see with Vinegar?' }))
    })
    expect(screen.getByRole('status').textContent).toBe(
      "You're offline. Ask again when you're connected; your Lab Book still works.",
    )
    expect(askLabBook).toHaveBeenCalledTimes(1)
  })
})
