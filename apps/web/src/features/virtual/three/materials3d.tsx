/**
 * Materials for the 3D bench (P8-31, BENCH-ART §8). Draw order is fixed so cups,
 * liquids and glass never flicker or show through in the wrong order:
 *   High:       glass body (transmission pass) → liquid (1) → front shine (3)
 *   Low/Medium: glass back faces (1) → liquid (2) → glass front faces (3)
 * Glass never writes depth. Liquids are lit like any surface and keep the table colour.
 */
import { useEffect, useMemo } from 'react'
import {
  BackSide,
  Color,
  FrontSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Material,
} from 'three'
import type { Surface } from '@/features/bench/catalog'
import type { RGB } from '@/features/bench/liquids'

export const ORDER = { back: 1, liquid: 2, front: 3, label: 10 } as const

/**
 * Tint of each surface when it is see-through: cool grey-blue rather than near white, so
 * glass still reads against the light tray and backdrop.
 */
const TINT: Record<Surface, string> = {
  pet: '#dfeaf2',
  glass: '#d6ebe8',
  pp: '#e8e8e2',
  steel: '#c9d1d8',
  latex: '#e94b3c',
}

/** The ink the fresnel rim and the lip ring darken toward: an outline in light and dark. */
export const RIM_INK = 'rgb(40,52,70)'
const INK = 'vec3(0.157, 0.204, 0.275)'

/**
 * Adds a cheap fresnel rim to a standard material: edges facing away from the viewer get
 * darker (toward the ink) and more opaque, with a little white on top, which reads as
 * glass without a transmission pass and stays visible on a light tray.
 */
function withFresnel<M extends MeshStandardMaterial>(m: M, strength: number): M {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, ${INK}, rim * 0.35);
      gl_FragColor.rgb += vec3(${(strength * 0.4).toFixed(2)}) * rim;
      gl_FragColor.a = clamp(gl_FragColor.a + rim * ${(strength * 0.9).toFixed(2)}, 0.0, 1.0);`,
    )
  }
  m.customProgramCacheKey = () => `fresnel-ink-${strength}`
  return m
}

/** Glass and clear plastic. `part` picks which faces this mesh draws. */
export function useGlassMaterials(
  surface: Surface,
  realistic: boolean,
  clear = false,
): { body: Material; back?: Material; front: Material } {
  const mats = useMemo(() => {
    const tint = new Color(TINT[surface])
    if (surface === 'steel')
      return {
        body: new MeshStandardMaterial({ color: tint, metalness: 0.85, roughness: 0.28 }),
        front: new MeshStandardMaterial({ visible: false }),
      }
    if (surface === 'latex')
      return {
        body: new MeshPhysicalMaterial({
          color: tint,
          roughness: 0.45,
          sheen: 0.6,
          sheenRoughness: 0.5,
        }),
        front: new MeshStandardMaterial({ visible: false }),
      }
    if (realistic) {
      // High: real transmission. Thin PET refracts less than glass.
      const body = new MeshPhysicalMaterial({
        color: tint,
        transmission: 1,
        // Thin, like the real walls: a thick value bends the view through the base off
        // the tray and leaves a dark wedge (seen in the gallery's first rounds).
        thickness: surface === 'glass' ? 0.0012 : 0.0004,
        ior: surface === 'pet' ? 1.57 : 1.5,
        roughness: 0.04,
        metalness: 0,
        specularIntensity: 1,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.1,
        side: FrontSide,
        // Glass never writes depth: the liquid behind the front wall must still draw.
        depthWrite: false,
      })
      // The front shine is drawn after the liquid, so the liquid never hides the glass's
      // highlights (transparent, no depth writes).
      const front = new MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.1,
        roughness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        specularIntensity: 1,
        depthWrite: false,
        side: FrontSide,
      })
      return { body, front }
    }
    if (clear) {
      // High-poly in AR (P8-56): no transmission (there is no backdrop to refract, and it
      // costs a full extra pass), but glossy physical glass with clear-coat reflections
      // from the studio environment and a fresnel edge, so it still reads as glass.
      const glossy = (side: typeof FrontSide | typeof BackSide, opacity: number) =>
        withFresnel(
          new MeshPhysicalMaterial({
            color: tint,
            transparent: true,
            opacity,
            roughness: 0.05,
            metalness: 0,
            clearcoat: 1,
            clearcoatRoughness: 0.05,
            specularIntensity: 1,
            envMapIntensity: 1.4,
            depthWrite: false,
            side,
          }),
          side === FrontSide ? 0.32 : 0.12,
        )
      return {
        body: glossy(BackSide, 0.28),
        back: glossy(BackSide, 0.28),
        front: glossy(FrontSide, 0.34),
      }
    }
    const make = (side: typeof FrontSide | typeof BackSide, opacity: number) =>
      withFresnel(
        new MeshStandardMaterial({
          color: tint,
          transparent: true,
          opacity,
          roughness: 0.12,
          metalness: 0,
          depthWrite: false,
          side,
        }),
        side === FrontSide ? 0.26 : 0.1,
      )
    return { body: make(BackSide, 0.28), back: make(BackSide, 0.28), front: make(FrontSide, 0.34) }
  }, [surface, realistic, clear])
  // R3F frees only what it creates: materials passed as props stay on the GPU unless
  // freed here (B-140: a new step's sources or the camera overlay leaked a set each time).
  useEffect(
    () => () => {
      mats.body.dispose()
      mats.back?.dispose()
      mats.front.dispose()
    },
    [mats],
  )
  return mats
}

/** A liquid in the table's colour. Cloudy liquids are less see-through and a touch rough. */
export function makeLiquidMaterial(rgb: RGB, opacity: number, turbidity: number) {
  const m = new MeshStandardMaterial({
    color: new Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 'srgb'),
    transparent: opacity < 0.999,
    opacity: Math.min(1, opacity + turbidity * 0.25),
    roughness: 0.12 + turbidity * 0.4,
    metalness: 0,
    depthWrite: true,
  })
  return m
}
