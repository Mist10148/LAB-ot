import type { BenchIntent } from './intents'

/** Drive the same 3D drag controller used by touch, without simulated pointer capture. */
export function driveHandScene<Ray>(
  intents: readonly BenchIntent[],
  drag: {
    dragging: () => boolean
    begin: (id: string) => void
    move: (ray: Ray) => void
    tilt: (deg: number) => void
    end: () => void
    cancel: () => void
  },
  rayAt: (x: number, y: number) => Ray | null,
) {
  for (const intent of intents) {
    switch (intent.type) {
      case 'carry':
        if (!drag.dragging()) drag.begin(intent.sourceId)
        break
      case 'move': {
        if (!drag.dragging()) break
        const ray = rayAt(intent.at.x, intent.at.z)
        if (ray) drag.move(ray)
        break
      }
      case 'tilt':
        if (drag.dragging()) drag.tilt(intent.deg)
        break
      case 'release':
        if (drag.dragging()) drag.end()
        break
      case 'cancel':
        if (drag.dragging()) drag.cancel()
        break
    }
  }
}
