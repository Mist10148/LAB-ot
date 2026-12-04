import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import '@/i18n'
import { PaperModePage } from '@/pages/PaperModePage'
import { PaperScan } from './PaperScan'
import { syntheticPhoto } from './synthetic'

const slow = { timeout: 30000 }
const tilted = {
  width: 640,
  height: 840,
  pageCorners: [
    { x: 80, y: 60 },
    { x: 570, y: 95 },
    { x: 600, y: 785 },
    { x: 45, y: 750 },
  ] as [
    { x: number; y: number },
    { x: number; y: number },
    { x: number; y: number },
    { x: number; y: number },
  ],
}

function chooseFile() {
  const input = screen.getByLabelText('Choose a photo', { selector: 'input' })
  fireEvent.change(input, {
    target: { files: [new File(['x'], 'sheet.jpg', { type: 'image/jpeg' })] },
  })
}

describe('PaperScan', () => {
  it('explains a failed scan, never shows success, and offers the checklist', slow, async () => {
    const onFallback = vi.fn()
    const photo = syntheticPhoto({ ...tilted, cover: ['tl'] })
    render(<PaperScan onFallback={onFallback} decode={async () => photo} />)
    chooseFile()
    const alert = await screen.findByRole('alert', {}, { timeout: 10000 })
    expect(alert).toHaveTextContent('The page was not scanned')
    expect(alert).toHaveTextContent('Only 3 of 4 corner squares were found. Missing: top left.')
    expect(screen.queryByText('All four corners found')).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Show the setup checklist' })[0])
    expect(onFallback).toHaveBeenCalledTimes(1)
  })

  it('reports success only when all four corners are found', slow, async () => {
    // jsdom has no canvas; the preview simply stays blank.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const photo = syntheticPhoto(tilted)
    const onScanned = vi.fn()
    render(<PaperScan onFallback={() => {}} onScanned={onScanned} decode={async () => photo} />)
    chooseFile()
    expect(
      await screen.findByText('All four corners found', {}, { timeout: 10000 }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'Straightened photo of the setup sheet' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    // The straightened page (A4 at 3 px/mm) is handed to step 4, which sends nothing by itself.
    expect(onScanned).toHaveBeenLastCalledWith(expect.objectContaining({ width: 630, height: 891 }))
  })

  it('says when a photo cannot be opened', async () => {
    render(
      <PaperScan
        onFallback={() => {}}
        decode={async () => {
          throw new Error('bad file')
        }}
      />,
    )
    chooseFile()
    expect(await screen.findByRole('alert')).toHaveTextContent('That photo could not be opened.')
  })

  it('offers the photo picker when there is no camera', async () => {
    // jsdom has no navigator.mediaDevices, like a browser without camera support.
    render(<PaperScan onFallback={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Use the camera' }))
    expect(await screen.findByText(/No camera is available here/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose a photo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Use the camera' })).not.toBeInTheDocument()
  })

  it('stops the camera tracks when the scan view closes', async () => {
    const stop = vi.fn()
    const stream = { getTracks: () => [{ stop }], getVideoTracks: () => [] }
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia },
      configurable: true,
    })
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const view = render(<PaperScan onFallback={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Use the camera' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Scan the page' })).toBeEnabled())
    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        video: expect.objectContaining({ facingMode: { ideal: 'environment' } }),
      }),
    )
    act(() => view.unmount())
    expect(stop).toHaveBeenCalled()
    play.mockRestore()
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })
})

describe('PaperModePage', () => {
  function renderAt(path: string) {
    const router = createMemoryRouter(
      [{ path: '/lessons/:lessonId/paper', element: <PaperModePage /> }],
      { initialEntries: [path] },
    )
    return render(<RouterProvider router={router} />)
  }

  it('links to the setup sheet and opens the offline setup checklist', () => {
    renderAt('/lessons/separating-mixtures/paper')
    expect(screen.getByRole('link', { name: 'Open the printable setup sheet' })).toHaveAttribute(
      'href',
      '/print?sheet=lab-setup',
    )
    expect(
      screen.getByText(/draw Cup A pouring into the funnel lined with cloth/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Setup checklist' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show the setup checklist' }))
    expect(screen.getByRole('heading', { name: 'Setup checklist' })).toHaveFocus()
    const funnel = screen.getByRole('checkbox', { name: /Funnel/ })
    fireEvent.click(funnel)
    expect(funnel).toBeChecked()
    expect(screen.getByRole('link', { name: 'Do the lesson with real materials' })).toHaveAttribute(
      'href',
      '/lessons/separating-mixtures',
    )
  })

  it('offers step 4 without sending anything before a scan', () => {
    renderAt('/lessons/separating-mixtures/paper')
    expect(screen.getByRole('heading', { name: '4. Name and check the setup' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send for AI analysis' })).toBeDisabled()
    expect(screen.getByText(/nothing is sent unless you choose AI analysis/)).toBeInTheDocument()
  })

  it('is not offered for lessons without Paper Mode', () => {
    renderAt('/lessons/simple-circuits/paper')
    expect(screen.queryByText('Paper Mode (preview)')).not.toBeInTheDocument()
  })
})
