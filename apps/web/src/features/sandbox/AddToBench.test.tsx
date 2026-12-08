import '@/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import axe from 'axe-core'
import { materialsFile } from '@/content'
import { buildInventory } from '@/features/finder/inventory'
import { AddToBench } from './AddToBench'

function scanOf(tally: Record<string, number>, removed: string[] = []) {
  const t = new Map(Object.entries(tally))
  return {
    detector: { tally: t },
    inventory: buildInventory(t, materialsFile.materials, { added: [], removed }),
  } as unknown as Parameters<typeof AddToBench>[0]['scan']
}

describe('AddToBench (P8-185)', () => {
  it('offers the scanned containers, ticked, and puts the ticked ones on', async () => {
    const onAdd = vi.fn(() => 3)
    const { container } = render(
      <AddToBench scan={scanOf({ bottle: 2, cup: 1 })} room={6} locale="en" onAdd={onAdd} />,
    )
    expect(screen.getByRole('heading', { name: 'Put these on the bench?' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /2 × Bottle/i })).toBeChecked()
    expect(screen.getByText(/go on the bench empty/)).toBeInTheDocument()
    const res = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Put 3 on the bench' }))
    expect(onAdd).toHaveBeenCalledWith([
      { item: 'cup', count: 1 },
      { item: 'bottle', count: 2 },
    ])
    expect(screen.getByRole('status')).toHaveTextContent('3 containers are on the bench.')
    // Everything went on: nothing left to offer.
    expect(screen.queryByRole('button', { name: /on the bench/ })).toBeNull()
  })
  it('an unticked kind stays off, and what does not fit waits', () => {
    const onAdd = vi.fn(() => 1)
    render(<AddToBench scan={scanOf({ bottle: 2, cup: 1 })} room={1} locale="en" onAdd={onAdd} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Cup/i }))
    expect(screen.getByText(/No room for 1 more/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Put 1 on the bench' }))
    expect(onAdd).toHaveBeenCalledWith([{ item: 'bottle', count: 1 }])
  })
  it('a bigger scan later offers only what is not on the bench yet', () => {
    const onAdd = vi.fn((items: { count: number }[]) => items.reduce((n, i) => n + i.count, 0))
    const { rerender } = render(
      <AddToBench scan={scanOf({ cup: 1 })} room={6} locale="en" onAdd={onAdd} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Put 1 on the bench' }))
    rerender(<AddToBench scan={scanOf({ cup: 2 })} room={5} locale="en" onAdd={onAdd} />)
    fireEvent.click(screen.getByRole('button', { name: 'Put 1 on the bench' }))
    expect(onAdd).toHaveBeenLastCalledWith([{ item: 'cup', count: 1 }])
  })
  it('a forbidden item on the table blocks it all', () => {
    render(
      <AddToBench
        scan={scanOf({ bleach_bottle: 1, cup: 2 })}
        room={6}
        locale="en"
        onAdd={vi.fn()}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent(/forbidden item/)
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('lists what the bench cannot hold yet', () => {
    render(<AddToBench scan={scanOf({ spoon: 1 })} room={6} locale="en" onAdd={vi.fn()} />)
    expect(screen.getByText(/Not on the bench yet: .*Spoon/i)).toBeInTheDocument()
  })
})
