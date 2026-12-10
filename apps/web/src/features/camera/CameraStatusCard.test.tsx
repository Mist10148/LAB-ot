import '@/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { CameraStatusCard } from './CameraStatusCard'

function setup(status: Parameters<typeof CameraStatusCard>[0]['status'], href?: string) {
  const onStart = vi.fn()
  render(
    <MemoryRouter>
      <CameraStatusCard status={status} onStart={onStart} otherModesHref={href} />
    </MemoryRouter>,
  )
  return onStart
}

describe('CameraStatusCard (P8-155)', () => {
  it('idle offers to turn the camera on', () => {
    const onStart = setup('idle')
    fireEvent.click(screen.getByRole('button', { name: 'Turn on camera' }))
    expect(onStart).toHaveBeenCalledOnce()
  })

  it('starting says so and offers no button', () => {
    setup('starting')
    expect(screen.getByRole('status')).toHaveTextContent(/Starting the camera/)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('an error explains itself and can be retried, with another mode offered', () => {
    const onStart = setup('error', '/lesson/x/start')
    expect(screen.getByRole('alert')).toHaveTextContent(/could not start/)
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }))
    expect(onStart).toHaveBeenCalledOnce()
    expect(screen.getByRole('link', { name: 'Choose another mode' })).toBeInTheDocument()
  })

  it('unsupported cannot be retried but points to another mode', () => {
    setup('unsupported', '/x')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('link', { name: 'Choose another mode' })).toBeInTheDocument()
  })

  it('on a plain http:// link it says the camera needs the https:// link', () => {
    const was = Object.getOwnPropertyDescriptor(window, 'isSecureContext')
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: false })
    try {
      setup('unsupported', '/x')
      expect(screen.getByRole('alert')).toHaveTextContent(/https:\/\//)
    } finally {
      if (was) Object.defineProperty(window, 'isSecureContext', was)
      else delete (window as { isSecureContext?: boolean }).isSecureContext
    }
  })
})
