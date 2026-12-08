import '@/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import axe from 'axe-core'
import { useSettings } from '@/lib/settings'
import { BenchToolbar } from './BenchTools'

describe('BenchToolbar (P8-164)', () => {
  it('switches the view and the camera, and keeps the controls in a sheet', () => {
    const onView = vi.fn()
    const onCamera = vi.fn()
    render(
      <BenchToolbar
        view="3d"
        onView={onView}
        canSwitchView
        camera={{ on: false, onChange: onCamera }}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '2D' }))
    expect(onView).toHaveBeenCalledWith('2d')
    fireEvent.click(screen.getByRole('button', { name: 'Show 3D over camera' }))
    expect(onCamera).toHaveBeenCalledWith(true)

    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Bench tools' }))
    const sheet = screen.getByRole('dialog', { name: 'Bench tools' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Buttons only' }))
    expect(useSettings.getState().arInteraction).toBe('buttons')
    fireEvent.click(within(sheet).getByRole('button', { name: 'No tray' }))
    expect(useSettings.getState().benchTray).toBe('none')
    useSettings.getState().update({ arInteraction: 'direct', benchTray: 'auto' })
  })

  it('offers no view switch where 3D cannot run and no camera without one', () => {
    render(<BenchToolbar view="2d" onView={vi.fn()} canSwitchView={false} />)
    expect(screen.queryByRole('group', { name: 'Bench view' })).toBeNull()
    expect(screen.queryByRole('button', { name: /camera/i })).toBeNull()
    expect(screen.getByRole('button', { name: 'Bench tools' })).toBeInTheDocument()
  })

  it('has no axe violations with the sheet open', async () => {
    const { container } = render(
      <BenchToolbar
        view="3d"
        onView={vi.fn()}
        canSwitchView
        camera={{ on: true, onChange: vi.fn() }}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Bench tools' }))
    const res = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations).toEqual([])
  })
})
