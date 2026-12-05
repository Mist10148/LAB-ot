/**
 * Celebration burst, in its own module so pages that only show medals and goals (Home)
 * don't load the animation library at start-up.
 */
import { useMemo } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import { cn } from '@/lib/utils'

/** A burst of sun rays and sparks for celebrations. Static under reduced motion. */
export function SunBurst({ className }: { className?: string }) {
  const sparks = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2
        const dist = 90 + (i % 3) * 30
        return {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist,
          delay: (i % 6) * 0.04,
          big: i % 4 === 0,
        }
      }),
    [],
  )
  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          'pointer-events-none absolute inset-0 grid place-items-center overflow-hidden',
          className,
        )}
        aria-hidden
      >
        <motion.div
          className="size-[28rem] rounded-full opacity-40"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, var(--color-sun-300) 0deg 6deg, transparent 6deg 24deg)',
            maskImage: 'radial-gradient(circle, black 20%, transparent 65%)',
            WebkitMaskImage: 'radial-gradient(circle, black 20%, transparent 65%)',
          }}
          initial={{ scale: 0.4, rotate: 0, opacity: 0 }}
          animate={{ scale: 1, rotate: 30, opacity: 0.4 }}
          transition={{ duration: 1, ease: 'easeOut' }}
        />
        {sparks.map((s, i) => (
          <motion.span
            key={i}
            className={cn('absolute rounded-full bg-sun-300', s.big ? 'size-2.5' : 'size-1.5')}
            initial={{ x: 0, y: 0, opacity: 1, scale: 0.5 }}
            animate={{ x: s.x, y: s.y, opacity: 0, scale: 1 }}
            transition={{ duration: 0.9, delay: 0.1 + s.delay, ease: 'easeOut' }}
          />
        ))}
      </div>
    </MotionConfig>
  )
}
