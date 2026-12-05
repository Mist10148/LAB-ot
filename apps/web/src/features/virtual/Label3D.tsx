/**
 * A vessel label as a sprite (B-104, BENCH-ART §6): Inter on a rounded pill, so it reads
 * at WCAG AA over the scene and over the camera feed, and always faces the viewer. It
 * shows the vessel's name and, once filled, the liquid's name ("A · pink-red"), so the
 * state is never told by colour alone. Drawn once the Inter font has loaded.
 */
import { useEffect, useMemo, useState } from 'react'
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three'
import { ORDER } from './three/materials3d'

const H = 96
const PAD = 26
const FONT = "600 44px 'Inter Variable', Inter, 'Segoe UI', system-ui, sans-serif"

/**
 * A rounded rectangle path. `CanvasRenderingContext2D.roundRect` needs Chrome 99 or
 * Safari 16; iOS 15 has WebGL 2 but not roundRect, and the TypeError knocked the whole
 * bench into 2D (B-111).
 */
export function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const k = Math.min(r, w / 2, h / 2)
  ctx.moveTo(x + k, y)
  ctx.arcTo(x + w, y, x + w, y + h, k)
  ctx.arcTo(x + w, y + h, x, y + h, k)
  ctx.arcTo(x, y + h, x, y, k)
  ctx.arcTo(x, y, x + w, y, k)
  ctx.closePath()
}

/** The label text: "A", or "A · pink-red" once there is a liquid. */
export const labelText = (label: string, state?: string | null) =>
  state ? `${label} · ${state.toLowerCase()}` : label

function drawLabel(
  text: string,
  highlight: boolean,
): { tex: CanvasTexture; aspect: number } | null {
  const measure = document.createElement('canvas').getContext('2d')
  if (!measure) return null
  measure.font = FONT
  const w = Math.ceil(Math.min(720, measure.measureText(text).width + PAD * 2))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  // Backing pill: --surface at 92% with a --line border; sun-yellow when highlighted.
  ctx.beginPath()
  roundedRect(ctx, 3, 3, w - 6, H - 6, (H - 6) / 2)
  ctx.fillStyle = highlight ? 'rgba(255, 203, 74, 0.96)' : 'rgba(255, 255, 255, 0.92)'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = highlight ? '#dd6a02' : '#ebe1d6'
  ctx.stroke()
  ctx.fillStyle = '#1f1510'
  ctx.font = FONT
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, H / 2 + 2, w - PAD)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.minFilter = LinearFilter
  tex.generateMipmaps = false
  return { tex, aspect: w / H }
}

/** Resolves when web fonts are ready (immediately where the API is missing). */
function useFontsReady() {
  const [ready, setReady] = useState(() => typeof document === 'undefined' || !document.fonts)
  useEffect(() => {
    if (ready) return
    let live = true
    void document.fonts.ready.then(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [ready])
  return ready
}

export function Label3D({
  text,
  position,
  highlight = false,
  /** Height of the pill in metres. */
  height = 0.03,
}: {
  text: string
  position: [number, number, number]
  highlight?: boolean
  height?: number
}) {
  const fonts = useFontsReady()
  const label = useMemo(() => drawLabel(text, highlight), [text, highlight, fonts]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => label?.tex.dispose(), [label])
  if (!label) return null
  return (
    <sprite
      position={position}
      scale={[height * label.aspect, height, 1]}
      renderOrder={ORDER.label}
    >
      <spriteMaterial
        map={label.tex}
        transparent
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
      />
    </sprite>
  )
}
