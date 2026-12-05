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

  it('LED (P7-06): dark on one battery, glows on two, and warns when backwards', () => {
    render(<CircuitBuilder storeKey="t3" />)
    tool('Battery')
    fireEvent.click(gap('1.1', '1.2'))
    tool('LED')
    fireEvent.click(gap('1.2', '2.2'))
    tool('Wire')
    fireEvent.click(gap('2.1', '2.2'))
    fireEvent.click(gap('1.1', '2.1'))
    expect(screen.getByRole('status')).toHaveTextContent(/needs about 2 volts/)
    expect(gap('1.2', '2.2')).toHaveAccessibleName(/LED, dark/)
    // Turn the LED around: now it is backwards.
    tool('LED')
    fireEvent.click(gap('1.2', '2.2'))
    expect(screen.getByRole('status')).toHaveTextContent(/wrong way round/)
  })

  it('LED glows with two batteries in series', () => {
    render(<CircuitBuilder storeKey="t4" />)
    tool('Battery')
    fireEvent.click(gap('1.1', '1.2'))
    fireEvent.click(gap('1.2', '1.3'))
    tool('LED')
    fireEvent.click(gap('1.3', '2.3'))
    tool('Wire')
    fireEvent.click(gap('2.2', '2.3'))
    fireEvent.click(gap('2.1', '2.2'))
    fireEvent.click(gap('1.1', '2.1'))
    expect(gap('1.3', '2.3')).toHaveAccessibleName(/LED, glowing/)
    expect(screen.getByRole('status')).toHaveTextContent(/burn out without a resistor/)
  })
})
