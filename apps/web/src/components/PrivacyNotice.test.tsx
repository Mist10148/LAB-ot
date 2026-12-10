import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/i18n'
import { useSettings } from '@/lib/settings'
import { PrivacyNotice } from './PrivacyNotice'

describe('first-run card', () => {
  beforeEach(() => useSettings.setState({ privacyAccepted: false, welcome: undefined }))

  it('counts as a way in, so the welcome page never follows it (B-233)', () => {
    render(
      <MemoryRouter>
        <PrivacyNotice />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: "OK, let's start" }))
    expect(useSettings.getState().privacyAccepted).toBe(true)
    expect(useSettings.getState().welcome).toBe('done')
  })
})
