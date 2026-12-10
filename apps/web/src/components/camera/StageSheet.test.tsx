import '@/i18n'
import { render, screen } from '@testing-library/react'
import { StageSheet } from './CameraStage'

describe('StageSheet', () => {
  it('indicates a recoverable problem without opening over the camera', () => {
    render(
      <StageSheet active defaultOpen={false} notice>
        <p>Fix the problem</p>
      </StageSheet>,
    )
    expect(
      screen.getByRole('button', { name: /Show controls.*Check an issue/, expanded: false }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Fix the problem')).not.toBeVisible()
  })
  it('opens itself on an error and brings the alert into view', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    const { rerender } = render(
      <StageSheet active defaultOpen={false}>
        <p>Controls</p>
      </StageSheet>,
    )
    expect(screen.getByRole('button', { expanded: false })).toBeInTheDocument()
    rerender(
      <StageSheet active defaultOpen={false} attention>
        <p>Controls</p>
        <p role="alert">Camera unavailable</p>
      </StageSheet>,
    )
    expect(screen.getByRole('button', { expanded: true })).toBeInTheDocument()
    await new Promise((r) => requestAnimationFrame(r))
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })
    expect(scroll.mock.contexts[0]).toBe(screen.getByRole('alert'))
  })
})
