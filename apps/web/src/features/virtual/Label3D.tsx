/**
 * A cup label drawn on a canvas texture and shown as a sprite (B-104). drei's <Html>
 * labels mounted a React root per cup and unmounted it during render ("Attempted to
 * synchronously unmount a root…") whenever the bench left the screen, and DOM labels
 * never show inside an immersive WebXR session. A sprite renders everywhere, always
 * faces the camera and costs one small texture.
 */
import { useEffect, useMemo } from 'react'
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three'

const W = 128
const H = 64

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

function drawLabel(text: string, highlight: boolean): CanvasTexture | null {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = highlight ? '#fbbf24' : '#fde68a'
  ctx.beginPath()
  roundedRect(ctx, 8, 8, W - 16, H - 16, 14)
  ctx.fill()
  ctx.fillStyle = '#1c1917'
  ctx.font = `800 ${text.length > 3 ? 22 : 30}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text.length > 8 ? `${text.slice(0, 7)}…` : text, W / 2, H / 2 + 1)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.minFilter = LinearFilter
  return tex
}

export function Label3D({
  text,
  position,
  highlight = false,
}: {
  text: string
  position: [number, number, number]
  highlight?: boolean
}) {
  const texture = useMemo(() => drawLabel(text, highlight), [text, highlight])
  useEffect(() => () => texture?.dispose(), [texture])
  if (!texture) return null
  return (
    <sprite position={position} scale={[0.07, 0.035, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  )
}
