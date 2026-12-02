import { render, screen } from '@testing-library/react'
import '@/i18n'
import type { Check } from '@/content/types'
import { SelfReport } from './SelfReport'

const bleach: Check = {
  id: 'no-bleach',
  type: 'absent',
  detectClass: 'bleach_bottle',
  severity: 'unsafe',
  fail: { en: 'x' },
}

describe('SelfReport forbidden lookalikes (B-15)', () => {
  it('asks the group to read the label when the camera sees a lookalike', () => {
    render(
      <SelfReport
        checks={[bleach]}
        confirmed={[]}
        onToggle={() => undefined}
        lookalikeSeen={() => 'plastic bottle'}
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/plastic bottle/)
  })

  it('shows no warning when nothing similar is in view', () => {
    render(<SelfReport checks={[bleach]} confirmed={[]} onToggle={() => undefined} />)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
