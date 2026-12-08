// P7-31: the overlay shows only for a passed drawing on a photographed page, and is
// forgotten when the drawing is edited or the page is photographed again.
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { getLesson } from '@/content'
import { filterWithFunnel } from './setupFixtures'
import type { PixelImage } from './scan'
import type { PaperSetup } from '../../../../../supabase/functions/_shared/paper-setups.ts'

const page: PixelImage = { width: 6, height: 9, data: new Uint8ClampedArray(6 * 9 * 4) }
const hooks: {
  scanned?: (p: PixelImage | null, m?: 'markers' | 'edges' | 'corners') => void
  cameraStart?: () => void
  live?: { on: boolean; onChange: (on: boolean) => void }
  checked?: (r: unknown, s: PaperSetup) => void
  changed?: () => void
} = {}

vi.mock('./PaperScan', () => ({
  PaperScan: (p: {
    onScanned: (x: PixelImage | null, m?: 'markers' | 'edges' | 'corners') => void
    onCameraStart?: () => void
  }) => {
    hooks.scanned = p.onScanned
    hooks.cameraStart = p.onCameraStart
    return null
  },
}))
vi.mock('./PaperLive', () => ({
  PaperLive: (p: { on: boolean; onChange: (on: boolean) => void }) => {
    hooks.live = p
    return <div data-testid="live" data-on={String(p.on)} />
  },
}))
vi.mock('./SetupRecognition', () => ({
  SetupRecognition: (p: {
    onChecked: (r: unknown, s: PaperSetup) => void
    onChanged: () => void
  }) => {
    hooks.checked = p.onChecked
    hooks.changed = p.onChanged
    return null
  },
}))

import { PaperStep } from './PaperStep'

const lesson = getLesson('separating-mixtures')!

function show(passed: boolean) {
  return render(
    <MemoryRouter>
      <PaperStep
        lesson={lesson}
        stepId="do-filter"
        passed={passed}
        onChecked={() => {}}
        onChanged={() => {}}
        onUseBench={() => {}}
      />
    </MemoryRouter>,
  )
}

const overlay = () => document.querySelector('[data-paper-overlay]')

describe('the overlay on the scanned photo (P7-31)', () => {
  it('appears only when the drawing passed on a photographed page', () => {
    const view = show(true)
    expect(overlay()).toBeNull()
    act(() => hooks.scanned!(page))
    expect(overlay()).toBeNull()
    act(() => hooks.checked!({}, filterWithFunnel()))
    expect(overlay()).not.toBeNull()
    view.unmount()
  })

  it('never appears for a drawing that did not pass', () => {
    show(false)
    act(() => hooks.scanned!(page))
    act(() => hooks.checked!({}, filterWithFunnel()))
    expect(overlay()).toBeNull()
    expect(screen.queryByText(/It is not live/)).toBeNull()
  })

  it('is forgotten when the drawing changes or the page is photographed again', () => {
    show(true)
    act(() => hooks.scanned!(page))
    act(() => hooks.checked!({}, filterWithFunnel()))
    expect(overlay()).not.toBeNull()
    act(() => hooks.changed!())
    expect(overlay()).toBeNull()
    act(() => hooks.checked!({}, filterWithFunnel()))
    expect(overlay()).not.toBeNull()
    act(() => hooks.scanned!(page))
    expect(overlay()).toBeNull()
  })
})

describe('the live view on the printed sheet (P7-07)', () => {
  it('is offered only for a passed drawing on a photographed printed sheet', () => {
    show(true)
    act(() => hooks.scanned!(page, 'markers'))
    expect(screen.queryByTestId('live')).toBeNull()
    act(() => hooks.checked!({}, filterWithFunnel()))
    expect(screen.getByTestId('live')).toBeInTheDocument()
  })

  it('is never offered for a plain page, which has no marks to follow', () => {
    show(true)
    act(() => hooks.scanned!(page, 'edges'))
    act(() => hooks.checked!({}, filterWithFunnel()))
    expect(screen.queryByTestId('live')).toBeNull()
    expect(document.querySelector('[data-paper-overlay]')).not.toBeNull()
    act(() => hooks.scanned!(page, 'corners'))
    act(() => hooks.checked!({}, filterWithFunnel()))
    expect(screen.queryByTestId('live')).toBeNull()
  })

  it('is never offered for a drawing that did not pass', () => {
    show(false)
    act(() => hooks.scanned!(page, 'markers'))
    act(() => hooks.checked!({}, filterWithFunnel()))
    expect(screen.queryByTestId('live')).toBeNull()
  })

  it('lets go of the camera when a new photo needs it, and goes away with an edit', () => {
    show(true)
    act(() => hooks.scanned!(page, 'markers'))
    act(() => hooks.checked!({}, filterWithFunnel()))
    act(() => hooks.live!.onChange(true))
    expect(screen.getByTestId('live')).toHaveAttribute('data-on', 'true')
    act(() => hooks.cameraStart!())
    expect(screen.getByTestId('live')).toHaveAttribute('data-on', 'false')
    act(() => hooks.changed!())
    expect(screen.queryByTestId('live')).toBeNull()
  })
})
