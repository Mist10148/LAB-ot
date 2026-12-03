import { fireEvent, render, screen } from '@testing-library/react'
import '@/i18n'
import { CircuitBuilder } from './CircuitBuilder'

const gap = (from: string, to: string) =>
  screen.getByRole('button', { name: new RegExp(`^Gap ${from} to ${to}:`) })
const tool = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))

describe('CircuitBuilder', () => {
  it('lights the bulb once the loop is closed, and reports the goal', () => {
    const onGoal = vi.fn()
    render(<CircuitBuilder storeKey="t1" goal="closed" onGoal={onGoal} />)
    tool('Battery')
    fireEvent.click(gap('1.1', '1.2'))
    tool('Bulb')
    fireEvent.click(gap('1.2', '2.2'))
    tool('Wire')
    fireEvent.click(gap('2.1', '2.2'))
    expect(onGoal).not.toHaveBeenCalled()
    // The last wire closes the loop (keyboard works too).
    fireEvent.keyDown(gap('1.1', '2.1'), { key: 'Enter' })
    expect(onGoal).toHaveBeenCalledTimes(1)
    expect(gap('1.2', '2.2')).toHaveAccessibleName(/glowing/)
    expect(screen.getByRole('status')).toHaveTextContent(/closed/)
  })

  it('warns about a short circuit', () => {
    render(<CircuitBuilder storeKey="t2" />)
    tool('Battery')
    fireEvent.click(gap('1.1', '1.2'))
    tool('Wire')
    fireEvent.click(gap('1.2', '2.2'))
    fireEvent.click(gap('2.1', '2.2'))
    fireEvent.click(gap('1.1', '2.1'))
    expect(screen.getByRole('status')).toHaveTextContent(/Short circuit/)
  })
})
