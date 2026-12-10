import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { Subject } from '@/content/types'

/*
 * LAB-ot's own illustrations, drawn in the same hand as the material icons: a 2.5 px ink line
 * with round caps, flat clay fills and one white highlight for the clay feel. Inline SVG (no
 * downloads, cached with the bundle). Always decorative: the words beside them carry meaning.
 */
const INK = '#303342'
const line = {
  fill: 'none',
  stroke: INK,
  strokeWidth: 2.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

function Art({
  viewBox,
  className,
  children,
}: {
  viewBox: string
  className?: string
  children: ReactNode
}) {
  return (
    <svg viewBox={viewBox} aria-hidden focusable="false" className={cn('h-auto', className)}>
      {children}
    </svg>
  )
}

/** Computer vision: a phone's viewfinder finding a clear cup on the table. */
export function ScannerArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 168 140" className={className}>
      <ellipse cx="86" cy="130" rx="62" ry="6" fill={INK} opacity="0.08" />
      <g {...line}>
        <path d="M20 66h38l-4 58H24z" fill="#fffefb" />
        <path d="M22.4 92h33.2l-1.9 32H24.3z" fill="#add8e6" stroke="none" />
        <path d="M20 66h38l-4 58H24z" />
        <path d="M27 74v38" stroke="#fff" strokeWidth="3" opacity="0.9" />
      </g>
      <g transform="rotate(9 118 70)">
        <rect x="84" y="12" width="66" height="114" rx="14" fill={INK} />
        <rect x="90" y="22" width="54" height="90" rx="7" fill="#d9eef5" />
        <g {...line} stroke="#1f5873" strokeWidth="3">
          <path d="M96 38v-8h8M138 38v-8h-8M96 96v8h8M138 96v8h-8" />
        </g>
        <g {...line} strokeWidth="2">
          <path d="M106 50h22l-2.5 34h-17z" fill="#fffefb" />
          <path d="M107.5 66h19l-1.4 18h-16.2z" fill="#add8e6" stroke="none" />
        </g>
        <rect x="102" y="88" width="30" height="9" rx="3" fill="#1f5873" />
        <circle cx="117" cy="119" r="3" fill="#fffefb" opacity="0.5" />
        <path
          d="M92 30q2-6 10-7"
          stroke="#fff"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.35"
          fill="none"
        />
      </g>
    </Art>
  )
}

/** The lesson library: an open lab notebook with a sketched flask and a pencil. */
export function NotebookArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 168 132" className={className}>
      <ellipse cx="84" cy="124" rx="66" ry="6" fill={INK} opacity="0.08" />
      <g {...line}>
        <path d="M84 24q-30-12-66-4v92q36-8 66 4z" fill="#fffefb" />
        <path d="M84 24q30-12 66-4v92q-36-8-66 4z" fill="#fffefb" />
        <path d="M84 24v92" />
      </g>
      <g stroke="#e3ded2" strokeWidth="2" strokeLinecap="round">
        <path d="M28 40q22-5 46 0M28 54q22-5 46 0M28 68q22-5 46 0M28 82q22-5 46 0" />
      </g>
      <path d="M103.5 74h29l4.5 9q1 3-2 3h-34q-3 0-2-3z" fill="#ffd1dc" />
      <g {...line} stroke="#8f3a2c" strokeWidth="2" strokeDasharray="0.5 4.5">
        <path d="M110 38h12M112 38v16l-12 26q-2 6 4 6h24q6 0 4-6l-12-26V38" />
      </g>
      <path
        d="M136 14v30l-6-5-6 5V14z"
        fill="#fdbcb4"
        stroke={INK}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <g transform="rotate(-32 60 100)" {...line}>
        <rect x="30" y="95" width="52" height="10" rx="2" fill="#ffdf9a" />
        <path d="M82 95l12 5-12 5z" fill="#fffefb" />
        <path d="M30 95v10" />
      </g>
    </Art>
  )
}

/** Virtual / AR lab: a flask held above a tracked surface, with its four markers. */
export function VirtualArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 168 132" className={className}>
      <path
        d="M14 102l46-22h94l-46 22z"
        fill="#e6e6fa"
        stroke={INK}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <g stroke="#4d4590" strokeWidth="1.5" opacity="0.5">
        <path d="M37 91h94M50 85h94M30 96h94M84 80l-30 22M114 80l-30 22" />
      </g>
      <g fill="#4d4590">
        <rect x="56" y="78" width="7" height="5" rx="1" />
        <rect x="146" y="78" width="7" height="5" rx="1" />
        <rect x="13" y="99" width="7" height="5" rx="1" />
        <rect x="104" y="99" width="7" height="5" rx="1" />
      </g>
      <path
        d="M84 72v18"
        stroke="#4d4590"
        strokeWidth="2"
        strokeDasharray="2 4"
        strokeLinecap="round"
      />
      <ellipse cx="84" cy="91" rx="12" ry="3.5" fill={INK} opacity="0.12" />
      <g {...line}>
        <path d="M77 12h14M79 12v18L64 58q-3 8 6 8h28q9 0 6-8L89 30V12" fill="#fffefb" />
        <path d="M68.5 48h31l4.3 10q2.5 6-5.8 6H70q-8.3 0-5.8-6z" fill="#e6e6fa" stroke="none" />
        <path d="M79 12v18L64 58q-3 8 6 8h28q9 0 6-8L89 30V12" />
      </g>
      <circle cx="80" cy="54" r="2.5" fill="#fffefb" />
      <circle cx="90" cy="57" r="1.8" fill="#fffefb" />
      <path d="M83 22v8" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.9" />
    </Art>
  )
}

/** One mark per subject, so a lesson's science reads before its title. */
export function SubjectArt({ subject, className }: { subject: Subject; className?: string }) {
  if (subject === 'physics')
    return (
      <Art viewBox="0 0 64 64" className={className}>
        <g {...line}>
          <path d="M18 14v20a14 14 0 0028 0V14h-9v20a5 5 0 01-10 0V14z" fill="#e6e6fa" />
          <path d="M18 14h9v7h-9zM37 14h9v7h-9z" fill="#c62a3f" />
        </g>
        <g
          fill="none"
          stroke="#4d4590"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="1 5"
        >
          <path d="M10 22q-6 14 6 28M54 22q6 14-6 28" />
        </g>
      </Art>
    )
  if (subject === 'biology')
    return (
      <Art viewBox="0 0 64 64" className={className}>
        <g {...line}>
          <path d="M12 46h40l-4 12H16z" fill="#fdbcb4" />
          <path d="M32 46V26" />
          <path d="M32 32q-14 2-16-12 14-2 16 12z" fill="#b5ead7" />
          <path d="M32 27q12-1 15-13-13-1-15 13z" fill="#b5ead7" />
        </g>
      </Art>
    )
  return (
    <Art viewBox="0 0 64 64" className={className}>
      <g {...line}>
        <path d="M25 8h14M27 8v16L14 48q-3 8 6 8h24q9 0 6-8L37 24V8" fill="#fffefb" />
        <path d="M18.4 40h27.2l4.3 8q3 8-5.9 8H20q-8.9 0-5.9-8z" fill="#ffd1dc" stroke="none" />
        <path d="M27 8v16L14 48q-3 8 6 8h24q9 0 6-8L37 24V8" />
      </g>
      <circle cx="28" cy="46" r="2.5" fill="#fffefb" />
      <circle cx="36" cy="49" r="1.8" fill="#fffefb" />
      <circle cx="40" cy="20" r="2.5" fill="none" stroke={INK} strokeWidth="2" />
      <circle cx="44" cy="12" r="1.8" fill="none" stroke={INK} strokeWidth="2" />
    </Art>
  )
}

/** A quiet shelf of jars drawn behind a hero: scenery, never in the way of words. */
export function ShelfBackdrop({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 320 90" className={className}>
      <g {...line} strokeWidth="2" opacity="0.28">
        <path d="M4 80h312" />
        <path d="M20 80V50q0-6 6-6h12q6 0 6 6v30M24 44v-6h16v6" />
        <path d="M66 80V36h22v44M70 36v-8h14v8" />
        <path d="M112 80l10-26V36h10v18l10 26z" />
        <path d="M168 80V58q0-8 12-8t12 8v22M174 50v-6h12v6" />
        <path d="M228 80V30M240 80V40M252 80V34M224 30h8M236 40h8M248 34h8" />
        <path d="M280 80v-20q0-10 14-10t14 10v20z" />
      </g>
    </Art>
  )
}
