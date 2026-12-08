import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import '@/i18n'
import { PaperScan } from './PaperScan'
import { plainPagePhoto, syntheticPhoto } from './synthetic'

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
  it('explains a failed scan, never shows success, and offers the bench', slow, async () => {
    const onFallback = vi.fn()
    const photo = syntheticPhoto({ ...tilted, cover: ['tl'] })
    render(<PaperScan onFallback={onFallback} decode={async () => photo} />)
    chooseFile()
    const alert = await screen.findByRole('alert', {}, { timeout: 10000 })
    expect(alert).toHaveTextContent('The page was not scanned')
    expect(alert).toHaveTextContent('Only 3 of 4 corner squares were found. Missing: top left.')
    expect(screen.queryByText('All four corners found')).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Use the on-screen bench instead' })[0])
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
    expect(screen.getByRole('img', { name: 'Straightened photo of the page' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    // The straightened page (A4 at 3 px/mm) is handed to step 4, which sends nothing by itself.
    expect(onScanned).toHaveBeenLastCalledWith(
      expect.objectContaining({ width: 630, height: 891 }),
      'markers',
    )
    // The printed sheet's outline comes from its markers: nothing to correct by hand.
    expect(screen.queryByRole('button', { name: 'Fix the page corners' })).toBeNull()
  })

  it(
    'a partly seen printed sheet also offers marking the page corners and the bench',
    slow,
    async () => {
      const onFallback = vi.fn()
      const photo = syntheticPhoto({ ...tilted, cover: ['tl'] })
      render(<PaperScan onFallback={onFallback} decode={async () => photo} />)
      chooseFile()
      const alert = await screen.findByRole('alert', {}, { timeout: 10000 })
      fireEvent.click(within(alert).getByRole('button', { name: 'Mark the page corners myself' }))
      expect(screen.getByText('Mark the page corners')).toBeInTheDocument()
    },
  )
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

// P7-22: plain notebook or scratch paper without markers.
describe('PaperScan on plain paper', () => {
  const size = { width: 600, height: 800 }
  const pageCorners = [
    { x: 90, y: 70 },
    { x: 520, y: 110 },
    { x: 545, y: 740 },
    { x: 60, y: 700 },
  ] as typeof tilted.pageCorners

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })

  /** jsdom has no layout: the photo is shown at its own size, so a tap is a photo pixel. */
  function tapPhoto(p: { x: number; y: number }) {
    const photo = screen.getByRole('img', { name: /page corners marked/ })
    vi.spyOn(photo, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: size.width,
      height: size.height,
    } as DOMRect)
    fireEvent.click(photo, { clientX: p.x, clientY: p.y })
  }

  it(
    'straightens a clear page from its edges, and its corners can still be fixed',
    slow,
    async () => {
      const onScanned = vi.fn()
      const photo = plainPagePhoto({ ...size, pageCorners, ruled: true })
      render(<PaperScan onFallback={() => {}} onScanned={onScanned} decode={async () => photo} />)
      chooseFile()
      expect(
        await screen.findByText('Page edges found', {}, { timeout: 10000 }),
      ).toBeInTheDocument()
      expect(onScanned).toHaveBeenLastCalledWith(
        expect.objectContaining({ width: 630, height: 891 }),
        'edges',
      )
      fireEvent.click(screen.getByRole('button', { name: 'Fix the page corners' }))
      expect(screen.getByText('4 of 4 corners marked.')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Straighten the page' }))
      expect(screen.getByText('Page straightened from your corners')).toBeInTheDocument()
    },
  )

  it(
    'asks for the corners when the edges are unclear, then straightens from the taps',
    slow,
    async () => {
      const onScanned = vi.fn()
      const photo = plainPagePhoto({ ...size, pageCorners, background: 225 })
      render(<PaperScan onFallback={() => {}} onScanned={onScanned} decode={async () => photo} />)
      chooseFile()
      expect(
        await screen.findByText(/not sure where the page edges are/, {}, { timeout: 10000 }),
      ).toBeInTheDocument()
      expect(onScanned).toHaveBeenLastCalledWith(null)
      fireEvent.click(screen.getByRole('button', { name: 'Clear the corners' }))
      expect(screen.getByRole('button', { name: 'Straighten the page' })).toBeDisabled()
      // Tapped out of order: they are put in page order.
      for (const i of [2, 0, 3, 1]) tapPhoto(pageCorners[i])
      expect(screen.getByText('4 of 4 corners marked.')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Straighten the page' }))
      expect(screen.getByText('Page straightened from your corners')).toBeInTheDocument()
      expect(onScanned).toHaveBeenLastCalledWith(
        expect.objectContaining({ width: 630, height: 891 }),
        'corners',
      )
    },
  )

  it('explains an invalid selection and keeps the photo for another try', slow, async () => {
    const onScanned = vi.fn()
    const photo = plainPagePhoto({ ...size, pageCorners, background: 225 })
    render(<PaperScan onFallback={() => {}} onScanned={onScanned} decode={async () => photo} />)
    chooseFile()
    await screen.findByText(/not sure where the page edges are/, {}, { timeout: 10000 })
    fireEvent.click(screen.getByRole('button', { name: 'Clear the corners' }))
    // Three page corners and one point in the middle of the page.
    for (const p of [pageCorners[0], pageCorners[1], pageCorners[2], { x: 400, y: 300 }])
      tapPhoto(p)
    fireEvent.click(screen.getByRole('button', { name: 'Straighten the page' }))
    expect(screen.getByRole('alert')).toHaveTextContent('These corners do not make a page shape.')
    expect(onScanned).not.toHaveBeenCalledWith(
      expect.objectContaining({ width: 630 }),
      expect.anything(),
    )
    // With four set, a tap moves the nearest corner: fix the wrong one and try again.
    tapPhoto(pageCorners[3])
    fireEvent.click(screen.getByRole('button', { name: 'Straighten the page' }))
    expect(screen.getByText('Page straightened from your corners')).toBeInTheDocument()
  })

  it(
    'offers the whole photo, another photo and the bench while marking corners',
    slow,
    async () => {
      const onFallback = vi.fn()
      const photo = plainPagePhoto({ ...size, pageCorners, background: 225 })
      render(<PaperScan onFallback={onFallback} decode={async () => photo} />)
      chooseFile()
      await screen.findByText(/not sure where the page edges are/, {}, { timeout: 10000 })
      fireEvent.click(screen.getByRole('button', { name: 'Clear the corners' }))
      fireEvent.click(screen.getByRole('button', { name: 'Use the whole photo' }))
      expect(screen.getByText('4 of 4 corners marked.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Choose another photo' })).toBeInTheDocument()
      fireEvent.click(screen.getAllByRole('button', { name: 'Use the on-screen bench instead' })[0])
      expect(onFallback).toHaveBeenCalledTimes(1)
    },
  )

  it('says when a photo is too small to read, with retry and the bench', async () => {
    const photo = { width: 150, height: 120, data: new Uint8ClampedArray(150 * 120 * 4) }
    render(<PaperScan onFallback={() => {}} decode={async () => photo} />)
    chooseFile()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The photo is too small to read.')
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(
      within(alert).getByRole('button', { name: 'Use the on-screen bench instead' }),
    ).toBeInTheDocument()
    expect(within(alert).queryByRole('button', { name: 'Mark the page corners myself' })).toBeNull()
  })
})
