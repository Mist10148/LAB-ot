// P8-235: a short written answer has to be a real attempt; missing key words only nudge.
import '@/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import type { Reflection } from '@/content/types'
import { ReflectionPanel } from './ReflectionPanel'

const short: Reflection = {
  id: 'why',
  type: 'short',
  prompt: { en: 'Why could the cloth catch the sand but not the salt?' },
  keywords: ['soluble', 'dissolve'],
}

function setup(r: Reflection = short) {
  const onSubmit = vi.fn()
  render(<ReflectionPanel reflections={[r]} answers={{}} onSubmit={onSubmit} />)
  const box = screen.getByRole('textbox')
  const send = () => fireEvent.click(screen.getByRole('button', { name: /submit answers/i }))
  const type = (text: string) => fireEvent.change(box, { target: { value: text } })
  return { onSubmit, send, type }
}

describe('ReflectionPanel short answers (P8-235)', () => {
  it('does not accept "yes" and says what to do', () => {
    const { onSubmit, send, type } = setup()
    type('yes')
    send()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/few words/i)
  })

  it('sends a real answer with the expected words straight away', () => {
    const { onSubmit, send, type } = setup()
    type('The salt will dissolve in water but the sand is insoluble.')
    send()
    expect(onSubmit).toHaveBeenCalledWith('why', expect.stringContaining('dissolve'))
  })

  it('nudges once for missing words, then sends the answer as written', () => {
    const { onSubmit, send, type } = setup()
    type('The sand was too big to go through the cloth.')
    send()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/send it again/i)
    send()
    expect(onSubmit).toHaveBeenCalledWith('why', 'The sand was too big to go through the cloth.')
  })

  it('a lesson without expected words only needs a real sentence', () => {
    const { onSubmit, send, type } = setup({ ...short, keywords: undefined })
    type('The sand was too big to go through the cloth.')
    send()
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
