import { roundedRect } from './Label3D'

describe('roundedRect (B-111)', () => {
  it('draws with arcTo only, so it works without CanvasRenderingContext2D.roundRect', () => {
    const calls: string[] = []
    const ctx = {
      moveTo: () => calls.push('moveTo'),
      arcTo: () => calls.push('arcTo'),
      closePath: () => calls.push('closePath'),
    } as unknown as CanvasRenderingContext2D
    roundedRect(ctx, 0, 0, 100, 40, 30)
    expect(calls).toEqual(['moveTo', 'arcTo', 'arcTo', 'arcTo', 'arcTo', 'closePath'])
  })
})
