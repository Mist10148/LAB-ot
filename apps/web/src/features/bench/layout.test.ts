import { layoutBench } from './layout'

const cups = ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id, item: 'cup' as const }))

describe('bench layout (P8-31, P8-37)', () => {
  it('stands sources in front on the left and vessels behind on the right', () => {
    const l = layoutBench(cups, [{ id: 'extract', item: 'jar' }])
    const src = l.items.find((i) => i.id === 'extract')!
    const a = l.items.find((i) => i.id === 'A')!
    expect(src.z).toBeGreaterThan(a.z)
    expect(src.x).toBeLessThan(a.x)
  })

  it('never overlaps items in a row and keeps them on the tray', () => {
    const l = layoutBench(cups, [
      { id: 's1', item: 'bottle' },
      { id: 's2', item: 'bottle' },
    ])
    const row = l.items.filter((i) => i.kind === 'vessel')
    for (let i = 1; i < row.length; i++)
      expect(row[i].x - row[i - 1].x).toBeGreaterThanOrEqual(row[i].r * 2)
    for (const i of l.items) {
      expect(Math.abs(i.x) + i.r).toBeLessThanOrEqual(l.tray.width / 2)
      expect(Math.abs(i.z) + i.r).toBeLessThanOrEqual(l.tray.depth / 2)
    }
  })

  it('makes room for a balloon above a bottle', () => {
    const plain = layoutBench([{ id: 'b', item: 'bottle' }], [])
    const balloon = layoutBench([{ id: 'b', item: 'bottle', balloon: {} }], [])
    expect(balloon.height).toBeGreaterThan(plain.height + 100)
  })
})
