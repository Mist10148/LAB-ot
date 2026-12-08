import '@/i18n'
import { act, render } from '@testing-library/react'
import { labBook, lessons } from '@/content'
import { useToasts } from '@/components/ui/toast'
import { labBookFrom } from './unlock'
import { LabBookUnlocks } from './LabBookUnlocks'

const view = {
  current: labBookFrom([], [], { lessons, tools: labBook.tools }, new Map()),
  ready: true,
}
vi.mock('@/features/challenge/useChallenge', () => ({
  useChallenge: () => ({ labBook: view.current, ready: view.ready }),
}))

const texts = () => useToasts.getState().toasts.map((x) => x.text)

afterEach(() => useToasts.setState({ toasts: [] }))

describe('LabBookUnlocks (P8-190)', () => {
  it('says nothing on start-up, then names what is new in one note', () => {
    const { rerender } = render(<LabBookUnlocks />)
    expect(texts()).toEqual([])
    view.current = labBookFrom(
      [
        {
          id: 's1',
          lessonId: 'baking-soda-balloon',
          mode: 'virtual',
          status: 'completed',
          startedAt: 1,
          completedAt: 2,
        },
      ],
      [],
      { lessons, tools: labBook.tools },
      new Map(),
    )
    act(() => rerender(<LabBookUnlocks />))
    // One note names the lesson and its four bench tools (four names, then a count).
    expect(texts()).toEqual([
      'New in your Lab Book: Baking Soda Balloon, Clear plastic cup, Plastic bottle, Teaspoon +1',
    ])
    expect(useToasts.getState().toasts[0].link?.to).toBe('/labbook?tab=lessons')
    // The same view again: nothing new.
    useToasts.setState({ toasts: [] })
    act(() => rerender(<LabBookUnlocks />))
    expect(texts()).toEqual([])
  })
})
