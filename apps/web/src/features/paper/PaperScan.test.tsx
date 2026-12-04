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
  it('explains a failed scan, never shows success, and offers the board', slow, async () => {
    const onFallback = vi.fn()
    const photo = syntheticPhoto({ ...tilted, cover: ['tl'] })
    render(<PaperScan onFallback={onFallback} decode={async () => photo} />)
    chooseFile()
    const alert = await screen.findByRole('alert', {}, { timeout: 10000 })
    expect(alert).toHaveTextContent('The page was not scanned')
    expect(alert).toHaveTextContent('Only 3 of 4 corner squares were found. Missing: top left.')
    expect(screen.queryByText('All four corners found')).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Use the digital circuit board' })[0])
    expect(onFallback).toHaveBeenCalledTimes(1)
  })

  it('reports success only when all four corners are found', slow, async () => {
    // jsdom has no canvas; the preview simply stays blank.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const photo = syntheticPhoto(tilted)
    render(<PaperScan onFallback={() => {}} decode={async () => photo} />)
    chooseFile()
    expect(
      await screen.findByText('All four corners found', {}, { timeout: 10000 }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'Straightened photo of the circuit grid' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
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

  it('offers the photo picker and the board when there is no camera', async () => {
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

  it('links to the printable grid and opens the offline circuit board', () => {
    renderAt('/lessons/simple-circuits/paper')
    expect(screen.getByRole('link', { name: 'Open the printable circuit grid' })).toHaveAttribute(
      'href',
      '/print?sheet=circuit-grid',
    )
    expect(screen.queryByRole('heading', { name: 'Digital circuit board' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Use the digital circuit board' }))
    expect(screen.getByRole('heading', { name: 'Digital circuit board' })).toHaveFocus()
    expect(screen.getByRole('radio', { name: 'Battery' })).toBeInTheDocument()
  })

  it('is not offered for lessons without Paper Mode', () => {
    renderAt('/lessons/red-cabbage-ph/paper')
    expect(screen.queryByText('Paper Mode (preview)')).not.toBeInTheDocument()
  })
})
