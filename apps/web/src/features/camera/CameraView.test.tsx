// A blocked or missing camera must never be a dead end: say how to fix it, offer a
// retry, and link back to the mode choice.
import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { CameraView } from './CameraView'
import type { CameraStatus } from './useCamera'

function renderView(status: CameraStatus, onStart = vi.fn()) {
  render(
    <MemoryRouter>
      <CameraView
        videoRef={createRef()}
        status={status}
        onStart={onStart}
        otherModesHref="/lessons/red-cabbage-ph"
      />
    </MemoryRouter>,
  )
  return onStart
}

describe('CameraView', () => {
  it('explains how to unblock the camera and lets the students try again', () => {
    const onStart = renderView('denied')
    expect(screen.getByText(/click the camera or lock icon in the address bar/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Choose another mode' })).toHaveAttribute(
      'href',
      '/lessons/red-cabbage-ph',
    )
  })

  it('offers another mode, not a retry, when the browser has no camera', () => {
    renderView('unsupported')
    expect(screen.getByText(/cannot use a camera here/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Choose another mode' })).toBeInTheDocument()
  })

  it('shows the start button before the camera is on', () => {
    const onStart = renderView('idle')
    fireEvent.click(screen.getByRole('button', { name: 'Turn on camera' }))
    expect(onStart).toHaveBeenCalledTimes(1)
  })
})

describe('CameraView detection labels', () => {
  const box = { x1: 10, y1: 10, x2: 50, y2: 50, score: 0.6, classId: 0 }
  function show(labels: string[], confirmed?: string[]) {
    const view = render(
      <MemoryRouter>
        <CameraView
          videoRef={createRef()}
          status="on"
          onStart={() => {}}
          detections={labels.map((label) => ({ ...box, label }))}
          frameSize={{ width: 100, height: 100 }}
          confirmedLabels={confirmed ? new Set(confirmed) : undefined}
        />
      </MemoryRouter>,
    )
    return view.container
  }

  it('marks unconfirmed matches as guesses and confirmed ones as counted', () => {
    const c = show(['cup'], [])
    expect(c.querySelector('[data-guess]')).not.toBeNull()
    expect(c.querySelector('[data-guess] span')?.textContent).toMatch(/Clear cup or glass\?/)
    expect(screen.getByText(/still checking/)).toBeInTheDocument()
  })

  it('draws confirmed matches solid, without a question mark', () => {
    const c = show(['cup'], ['cup'])
    expect(c.querySelector('[data-guess]')).toBeNull()
    expect(c.querySelector('.absolute.rounded-lg span')?.textContent).not.toMatch(/\?/)
  })

  it('always draws safety warnings solid', () => {
    const c = show(['bleach_bottle'], [])
    expect(c.querySelector('[data-guess]')).toBeNull()
  })
})
