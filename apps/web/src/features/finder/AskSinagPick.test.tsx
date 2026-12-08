import { act, fireEvent, render, screen } from '@testing-library/react'
import '@/i18n'
import { AskSinagPick, PICK_TIMEOUT_MS } from './AskSinagPick'
import type { Suggestion } from './score'

vi.mock('@/lib/backend', () => ({ isSupabaseConfigured: true }))
vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  functionsUrl: () => 'https://example.test/functions/v1/ai-teacher',
  getAccessToken: async () => null,
}))

const askPicks = vi.fn()
vi.mock('@/features/ai/client', async (orig) => ({
  ...(await orig<typeof import('@/features/ai/client')>()),
  askPicks: (...a: unknown[]) => askPicks(...a),
}))

const entry = (id: string) =>
  ({
    entry: { id, title: { en: id }, durationMinutes: 20, grades: [5, 6] },
    tier: 'ready',
    missing: [],
  }) as unknown as Suggestion

describe('AskSinagPick (B-152)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    askPicks.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('gives up on a pick that never answers, so the button works again', async () => {
    let signal: AbortSignal | undefined
    askPicks.mockImplementation(
      (_p: unknown, s: AbortSignal) =>
        new Promise((_, reject) => {
          signal = s
          s.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )
    const onPicks = vi.fn()
    render(
      <AskSinagPick suggestions={[entry('a'), entry('b')]} inventoryIds={[]} onPicks={onPicks} />,
    )
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('button')).toBeDisabled()
    await act(async () => {
      vi.advanceTimersByTime(PICK_TIMEOUT_MS)
    })
    expect(signal?.aborted).toBe(true)
    expect(screen.getByRole('button')).toBeEnabled()
    expect(onPicks).not.toHaveBeenCalled()
  })

  it('cancels a pick still on its way when the Finder closes', () => {
    let signal: AbortSignal | undefined
    askPicks.mockImplementation((_p: unknown, s: AbortSignal) => {
      signal = s
      return new Promise(() => {})
    })
    const { unmount } = render(
      <AskSinagPick suggestions={[entry('a'), entry('b')]} inventoryIds={[]} onPicks={vi.fn()} />,
    )
    fireEvent.click(screen.getByRole('button'))
    unmount()
    expect(signal?.aborted).toBe(true)
  })
})
