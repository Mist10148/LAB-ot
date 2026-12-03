import { fireEvent, render, screen } from '@testing-library/react'
import axe from 'axe-core'
import '@/i18n'
import { SafetyCheckCard } from './SafetyCheckCard'
import { useFinderStore } from './store'

describe('SafetyCheckCard', () => {
  beforeEach(() => useFinderStore.setState({ nearby: [] }))

  it('is calm when nothing dangerous is nearby', () => {
    render(<SafetyCheckCard inventoryIds={['vinegar', 'red_cabbage']} />)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('warns to move bleach away and never to mix it with the vinegar on the table', async () => {
    const { container } = render(<SafetyCheckCard inventoryIds={['vinegar', 'red_cabbage']} />)
    fireEvent.click(screen.getByRole('button', { name: /Bleach/ }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(/Never mix Bleach .* with Vinegar: it makes chlorine gas/)
    expect(screen.getByRole('button', { name: /Bleach/ })).toHaveAttribute('aria-pressed', 'true')
    const { violations } = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    })
    expect(violations).toEqual([])
  })
})
