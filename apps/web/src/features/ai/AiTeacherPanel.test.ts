import { getLesson } from '@/content'
import { nextOfflineHint } from './AiTeacherPanel'

describe('nextOfflineHint', () => {
  const step = getLesson('red-cabbage-ph')!.stages[2].steps[0] // do-a

  it('walks the hint ladder for the current issue', () => {
    expect(nextOfflineHint(step, 'en', 'cupA-acidic', 0)).toMatch(/Look at cup A/)
    expect(nextOfflineHint(step, 'en', 'cupA-acidic', 1)).toMatch(/5 more drops/)
    expect(nextOfflineHint(step, 'en', 'cupA-acidic', 5)).toMatch(/5 more drops/)
  })

  it('uses the requested language', () => {
    expect(nextOfflineHint(step, 'fil', 'cupA-acidic', 1)).toMatch(/patak/)
  })

  it('falls back to the first hinted check when there is no issue', () => {
    expect(nextOfflineHint(step, 'en', undefined, 0)).toBeTruthy()
  })
})
