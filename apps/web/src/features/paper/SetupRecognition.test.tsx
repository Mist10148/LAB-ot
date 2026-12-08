// P7-04, P7-05: on-demand recognition, correcting the diagram, the setup check, and the
// fallbacks when recognition is unavailable or offline.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { getLesson } from '@/content'
import { RecognitionError } from './recognize'
import type { PixelImage } from './scan'
import { resetRecognitionAvailability, SetupRecognition } from './SetupRecognition'
import { evaporateSetup, filterClothOnly, filterWithFunnel } from './setupFixtures'

const lesson = getLesson('separating-mixtures')!
const page: PixelImage = { width: 2, height: 2, data: new Uint8ClampedArray(16) }
const encode = vi.fn(async () => 'abcd')

function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true })
}

afterEach(() => {
  setOnline(true)
  encode.mockClear()
  resetRecognitionAvailability()
})

describe('SetupRecognition', () => {
  it('sends nothing until the students start it, after a clear notice', () => {
    const recognize = vi.fn()
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={null}
        onFallback={() => {}}
        encode={encode}
        recognize={recognize}
      />,
    )
    expect(screen.getByText(/only the straightened page from step 3 is sent/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send for AI analysis' })).toBeDisabled()
    expect(screen.getByText(/Scan the page in step 3 first/)).toBeInTheDocument()
    expect(recognize).not.toHaveBeenCalled()
    expect(encode).not.toHaveBeenCalled()
  })

  it('recognizes, makes the students review unsure items, then checks the setup', async () => {
    const setup = filterWithFunnel()
    setup.apparatus[2] = { ...setup.apparatus[2], unsure: true }
    const recognize = vi.fn().mockResolvedValue({ setup, ignored: 0 })
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={() => {}}
        encode={encode}
        recognize={recognize}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))
    expect(await screen.findByText(/Filled in by AI from your drawing/)).toBeInTheDocument()
    expect(encode).toHaveBeenCalledWith(page)
    expect(recognize).toHaveBeenCalledWith(
      { lessonId: 'separating-mixtures', stepId: 'do-filter', language: 'en', imageBase64: 'abcd' },
      expect.any(AbortSignal),
    )
    // The uncertain cloth is marked and blocks the check until it is reviewed.
    expect(screen.getByRole('img', { name: /Cloth \(Check this\)/ })).toBeInTheDocument()
    const confirm = screen.getByRole('button', { name: 'Check the setup' })
    expect(confirm).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Looks right: Cloth' }))
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)
    const result = screen.getByRole('status')
    expect(within(result).getByText('Your setup matches this step.')).toBeInTheDocument()
    expect(within(result).getByText(/Decant through the cloth/)).toBeInTheDocument()
  })

  it('checks the drawing against the step it was opened for, and reports the result (P7-21, P7-23)', async () => {
    const onChecked = vi.fn()
    // At the evaporating step the client has already left out the filter apparatus (P7-23):
    // only Cup A is left, and the students are told what was left out.
    const cupOnly = filterWithFunnel()
    cupOnly.apparatus = cupOnly.apparatus.filter((a) => a.id === 'A')
    cupOnly.relations = []
    const recognize = vi.fn().mockResolvedValue({ setup: cupOnly, ignored: 2 })
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-evaporate"
        page={page}
        onFallback={() => {}}
        onChecked={onChecked}
        encode={encode}
        recognize={recognize}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))
    await screen.findByText(/Filled in by AI/)
    expect(recognize.mock.calls[0][0]).toMatchObject({ stepId: 'do-evaporate' })
    expect(screen.getByText(/belong to another step of this lesson.*\(2\)/)).toBeInTheDocument()
    // The AI draft alone never passes the step: nothing is reported before the check.
    expect(onChecked).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Check the setup' }))
    // A failed check is an alert that says what to fix, never the correct state.
    const result = screen.getByRole('alert')
    expect(within(result).getByText(/Evaporate the water in the sun/)).toBeInTheDocument()
    expect(
      within(result).getByText('Fix the marked parts before you do this step.'),
    ).toBeInTheDocument()
    expect(onChecked).toHaveBeenCalledTimes(1)
    expect(onChecked.mock.calls[0][0].passed).toBe(false)
    expect(onChecked.mock.calls[0][0].checks).toContainEqual({ id: 'dish_present', status: 'fail' })
  })

  it('a failed check lists only what to fix, then returns to editing (P7-24)', async () => {
    const onChecked = vi.fn()
    const drawn = filterClothOnly()
    // The drawing's arrow points from the receiving cup back into the cloth.
    drawn.relations = [
      { type: 'in', item: 'C', holder: 'B', unsure: false },
      { type: 'flow', from: 'B', to: 'C', unsure: false },
    ]
    const recognize = vi.fn().mockResolvedValue({ setup: drawn, ignored: 0 })
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={() => {}}
        onChecked={onChecked}
        encode={encode}
        recognize={recognize}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))
    await screen.findByText(/Filled in by AI/)
    fireEvent.click(screen.getByRole('button', { name: 'Check the setup' }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Fix the marked parts before you do this step.')
    expect(alert).toHaveTextContent(/An arrow points the wrong way/)
    // Nothing is shown as done, and the success text never appears.
    expect(within(alert).queryByText(/^Done:/)).toBeNull()
    expect(screen.queryByText('Your setup matches this step.')).toBeNull()
    expect(alert).not.toHaveTextContent('The cloth sits over the receiving cup')
    expect(onChecked.mock.calls[0][0].passed).toBe(false)
    // Back to editing: turn the arrow round, then the source cup pours into the cloth.
    fireEvent.click(screen.getByRole('button', { name: 'Edit the setup' }))
    fireEvent.click(
      screen.getByRole('button', { name: 'Turn the arrow round: Cup B pours into Cloth' }),
    )
    expect(screen.getByText('Cloth pours into Cup B')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Poured from' }), {
      target: { value: 'A' },
    })
    fireEvent.change(screen.getByRole('combobox', { name: 'Into' }), { target: { value: 'C' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add pour' }))
    fireEvent.click(screen.getByRole('button', { name: 'Check the setup' }))
    expect(screen.getByText('Your setup matches this step.')).toBeInTheDocument()
    expect(onChecked.mock.calls.at(-1)![0].passed).toBe(true)
  })

  it('removes a false detection and adds a missed item before checking', async () => {
    const drawn = evaporateSetup()
    // The AI took a cup for the dish and missed the dish.
    drawn.apparatus = [
      drawn.apparatus[0],
      { id: 'X', type: 'cup', label: 'Cup', x: 100, y: 180, w: 60, h: 15, unsure: true },
    ]
    drawn.relations = []
    const recognize = vi.fn().mockResolvedValue({ setup: drawn, ignored: 0 })
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-evaporate"
        page={page}
        onFallback={() => {}}
        encode={encode}
        recognize={recognize}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))
    await screen.findByText(/Filled in by AI/)
    // The unsure item blocks the check until it is reviewed (here: removed).
    expect(screen.getByRole('button', { name: 'Check the setup' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Remove: Cup' }))
    expect(screen.getByRole('button', { name: 'Check the setup' })).toBeEnabled()
    fireEvent.change(screen.getByRole('combobox', { name: 'Add a missed item' }), {
      target: { value: 'shallow_dish' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Poured from' }), {
      target: { value: 'B' },
    })
    const dish = screen.getAllByRole('combobox', { name: 'Into' })[0] as HTMLSelectElement
    fireEvent.change(dish, { target: { value: [...dish.options].at(-1)!.value } })
    fireEvent.click(screen.getByRole('button', { name: 'Add pour' }))
    fireEvent.click(screen.getByRole('button', { name: 'Check the setup' }))
    expect(screen.getByText('Your setup matches this step.')).toBeInTheDocument()
  })

  it('reports the checked setup and every change that makes an earlier result stale (P7-25)', () => {
    const onChecked = vi.fn()
    const onChanged = vi.fn()
    const { rerender } = render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-evaporate"
        page={null}
        onFallback={() => {}}
        onChecked={onChecked}
        onChanged={onChanged}
      />,
    )
    // Opening the step (or coming back after a reload) keeps a saved result.
    expect(onChanged).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Enter the setup by hand' }))
    expect(onChanged).toHaveBeenCalledTimes(1)
    fireEvent.change(screen.getByRole('combobox', { name: 'Add a missed item' }), {
      target: { value: 'shallow_dish' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(onChanged).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('button', { name: 'Check the setup' }))
    expect(onChecked).toHaveBeenCalledTimes(1)
    expect(onChecked.mock.calls[0][1].apparatus.map((a: { type: string }) => a.type)).toEqual([
      'shallow_dish',
    ])
    // Going back to edit, and a new scan, both make the result stale.
    fireEvent.click(screen.getByRole('button', { name: 'Edit the setup' }))
    expect(onChanged).toHaveBeenCalledTimes(3)
    rerender(
      <SetupRecognition
        lesson={lesson}
        stepId="do-evaporate"
        page={page}
        onFallback={() => {}}
        onChecked={onChecked}
        onChanged={onChanged}
      />,
    )
    expect(onChanged).toHaveBeenCalledTimes(4)
  })

  it('offers only the active step’s apparatus for hand entry (P7-23)', () => {
    const typesAt = (stepId: string) => {
      const { unmount } = render(
        <SetupRecognition lesson={lesson} stepId={stepId} page={null} onFallback={() => {}} />,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Enter the setup by hand' }))
      const options = within(screen.getByRole('combobox', { name: 'Add a missed item' }))
        .getAllByRole('option')
        .map((o) => (o as HTMLOptionElement).value)
        .filter(Boolean)
      unmount()
      return options
    }
    expect(typesAt('do-filter')).toEqual(['cup', 'cloth', 'funnel'])
    expect(typesAt('do-evaporate')).toEqual(['cup', 'shallow_dish'])
  })

  it('explains a step without AI analysis and keeps hand entry and the bench', async () => {
    const onFallback = vi.fn()
    const recognize = vi.fn().mockRejectedValue(new RecognitionError('unsupported_step'))
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={onFallback}
        encode={encode}
        recognize={recognize}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('AI analysis is not available for this step.')
    expect(within(alert).queryByRole('button', { name: 'Try again' })).toBeNull()
    fireEvent.click(within(alert).getByRole('button', { name: 'Use the on-screen bench instead' }))
    expect(onFallback).toHaveBeenCalledTimes(1)
    fireEvent.click(within(alert).getByRole('button', { name: 'Enter the setup by hand' }))
    expect(screen.getByText(/Add each item from your drawing/)).toBeInTheDocument()
  })

  it('shows nothing at a step that has no drawable setup', () => {
    const { container } = render(
      <SetupRecognition lesson={lesson} stepId="do-settle" page={page} onFallback={() => {}} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('lets students correct the diagram before checking', async () => {
    const recognize = vi.fn().mockResolvedValue({ setup: filterWithFunnel(), ignored: 0 })
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={() => {}}
        encode={encode}
        recognize={recognize}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))
    await screen.findByText(/Filled in by AI/)
    // Remove the pour into the cloth: the check now asks for it.
    fireEvent.click(screen.getByRole('button', { name: 'Remove: Cup A pours into Cloth' }))
    fireEvent.click(screen.getByRole('button', { name: 'Check the setup' }))
    expect(screen.getByText('Fix the marked parts before you do this step.')).toBeInTheDocument()
    expect(screen.getByText(/Show the liquid from the other cup being poured/)).toBeInTheDocument()
    // Edit again and add the pour back.
    fireEvent.click(screen.getByRole('button', { name: 'Edit the setup' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Poured from' }), {
      target: { value: 'A' },
    })
    fireEvent.change(screen.getByRole('combobox', { name: 'Into' }), { target: { value: 'C' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add pour' }))
    // Rename a cup and remove the funnel; the cloth then needs a new place to sit.
    fireEvent.change(screen.getAllByRole('textbox', { name: 'Label' })[0], {
      target: { value: 'Baso A' },
    })
    expect(screen.getByRole('group', { name: 'Baso A' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove: Funnel' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Cloth sits in' }), {
      target: { value: 'B' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Check the setup' }))
    expect(screen.getByText('Your setup matches this step.')).toBeInTheDocument()
    expect(screen.getByText(/No funnel\? Holding the cloth/)).toBeInTheDocument()
  })

  it('checks the evaporating step with the lesson’s sun-only note and a drawn flame', () => {
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-evaporate"
        page={null}
        onFallback={() => {}}
        encode={encode}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Enter the setup by hand' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Add a missed item' }), {
      target: { value: 'shallow_dish' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    // The step decides the setup: there is nothing to pick (P7-21).
    expect(screen.queryByRole('radio')).toBeNull()
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Our drawing shows a flame, candle or stove' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Check the setup' }))
    expect(screen.getByText('Fix the marked parts before you do this step.')).toBeInTheDocument()
    expect(screen.getAllByText(/Use only the sun to evaporate the water/).length).toBeGreaterThan(0)
    expect(
      screen.getByText(/Remove the flame, candle or stove from your setup/),
    ).toBeInTheDocument()
  })

  it.each([
    ['not_enabled', /not switched on yet/],
    ['invalid_output', /could not be used, so nothing was filled in/],
    ['rate_limited', /Too many requests/],
    ['provider', /did not answer/],
  ] as const)('explains %s and keeps every other path open', async (why, text) => {
    const onFallback = vi.fn()
    const recognize = vi.fn().mockRejectedValue(new RecognitionError(why))
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={onFallback}
        encode={encode}
        recognize={recognize}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(text)
    expect(screen.queryByText(/Filled in by AI/)).not.toBeInTheDocument()
    fireEvent.click(within(alert).getByRole('button', { name: 'Use the on-screen bench instead' }))
    expect(onFallback).toHaveBeenCalledTimes(1)
    fireEvent.click(within(alert).getByRole('button', { name: 'Enter the setup by hand' }))
    expect(screen.getByText(/Add each item from your drawing/)).toBeInTheDocument()
  })

  it('works offline: no request, a clear message, and hand entry still checks the setup', () => {
    setOnline(false)
    const recognize = vi.fn()
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={() => {}}
        encode={encode}
        recognize={recognize}
      />,
    )
    expect(screen.getByRole('button', { name: 'Send for AI analysis' })).toBeDisabled()
    expect(screen.getByText(/You are offline/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Enter the setup by hand' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add' })) // a cup
    fireEvent.click(screen.getByRole('button', { name: 'Check the setup' }))
    expect(screen.getByText('Add the cloth that catches the sand.')).toBeInTheDocument()
    expect(recognize).not.toHaveBeenCalled()
    expect(encode).not.toHaveBeenCalled()
  })

  it('updates when the connection drops', () => {
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={() => {}}
        encode={encode}
      />,
    )
    expect(screen.getByRole('button', { name: 'Send for AI analysis' })).toBeEnabled()
    act(() => {
      setOnline(false)
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByRole('button', { name: 'Send for AI analysis' })).toBeDisabled()
  })

  it('without an AI service, offers hand entry and the checklist only (P5-14)', () => {
    const recognize = vi.fn()
    const onFallback = vi.fn()
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={onFallback}
        encode={encode}
        recognize={recognize}
        available={false}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Send for AI analysis' })).toBeNull()
    expect(screen.getByText(/AI analysis is not available here/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Use the on-screen bench instead' }))
    expect(onFallback).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Enter the setup by hand' }))
    expect(screen.getByText(/Add each item from your drawing/)).toBeInTheDocument()
    expect(recognize).not.toHaveBeenCalled()
  })

  it('stops offering AI analysis once the server says it is switched off', async () => {
    const recognize = vi.fn().mockRejectedValue(new RecognitionError('not_enabled'))
    const { unmount } = render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={() => {}}
        encode={encode}
        recognize={recognize}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))
    const alert = await screen.findByRole('alert')
    expect(within(alert).queryByRole('button', { name: 'Try again' })).toBeNull()
    unmount()
    render(
      <SetupRecognition
        lesson={lesson}
        stepId="do-filter"
        page={page}
        onFallback={() => {}}
        encode={encode}
        recognize={recognize}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Send for AI analysis' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Enter the setup by hand' })).toBeInTheDocument()
    expect(recognize).toHaveBeenCalledTimes(1)
  })
})
