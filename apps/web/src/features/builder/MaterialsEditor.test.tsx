import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { QuantityInput } from './MaterialsEditor'
import { MAX_QUANTITY } from './custom'

function Harness({ onCommit }: { onCommit: (n: number) => void }) {
  const [v, setV] = useState(5)
  return (
    <QuantityInput
      value={v}
      onCommit={(n) => {
        onCommit(n)
        setV(n)
      }}
    />
  )
}

describe('QuantityInput (B-117)', () => {
  it('keeps an empty box while typing and restores the value on blur', () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    const box = screen.getByRole('spinbutton') as HTMLInputElement
    fireEvent.change(box, { target: { value: '' } })
    expect(box.value).toBe('')
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.blur(box)
    expect(box.value).toBe('5')
  })

  it('saves valid numbers as typed and clamps on blur', () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    const box = screen.getByRole('spinbutton') as HTMLInputElement
    fireEvent.change(box, { target: { value: '7' } })
    expect(onCommit).toHaveBeenLastCalledWith(7)
    fireEvent.change(box, { target: { value: '0' } })
    fireEvent.blur(box)
    expect(onCommit).toHaveBeenLastCalledWith(1)
    fireEvent.change(box, { target: { value: String(MAX_QUANTITY + 50) } })
    fireEvent.blur(box)
    expect(box.value).toBe(String(MAX_QUANTITY))
  })
})
