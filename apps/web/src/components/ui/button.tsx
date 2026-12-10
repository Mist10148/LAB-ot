import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success'
type Size = 'sm' | 'md' | 'lg'

/* Clay Notebook: filled buttons are raised clay with a translucent rim and sink 2 px into a
   concave press (clay-press); secondary actions stay flat. One filled button per screen. */
const RIM = 'border-white/40 dark:border-white/10'

/* Marker Notebook: a 2.5 px ink outline and a solid offset shadow it sinks into. */
const MARKER_FILLED = 'mkr:border-edge mkr:shadow-drop'

const variants: Record<Variant, string> = {
  // Dark-ink clay (light clay at night): reads as the one main action on any pastel.
  primary: cn(
    RIM,
    'bg-ink text-canvas shadow-clay-dark hover:bg-ink/90',
    MARKER_FILLED,
    'mkr:bg-brand-600 mkr:text-white mkr:hover:bg-brand-700',
  ),
  // Peach clay, fixed ink text so it stays 7.8:1 in both themes.
  secondary: cn(
    RIM,
    'bg-clay-peach text-[#303342] shadow-clay hover:bg-[#fdc9c2]',
    MARKER_FILLED,
    'mkr:bg-sun-300 mkr:text-brand-950 mkr:hover:bg-sun-200',
  ),
  outline:
    'border-ink/25 bg-surface text-ink hover:border-ink/45 hover:bg-surface-2 mkr:border-edge mkr:hover:border-edge',
  ghost: 'border-transparent text-ink-muted hover:bg-surface-2 hover:text-ink',
  danger: cn(RIM, 'bg-danger text-white shadow-clay-dark hover:brightness-95', MARKER_FILLED),
  success: cn(RIM, 'bg-ok text-white shadow-clay-dark hover:brightness-95', MARKER_FILLED),
}

const sizes: Record<Size, string> = {
  // 44 px at the smallest: WCAG 2.5.5 and Apple HIG (P8-160).
  sm: 'min-h-11 min-w-11 px-3 text-sm',
  md: 'min-h-12 px-4 text-base',
  lg: 'min-h-14 px-6 text-lg',
}

interface StyleProps {
  variant?: Variant
  size?: Size
  block?: boolean
}

export function buttonClasses(
  { variant = 'primary', size = 'md', block }: StyleProps,
  className?: string,
) {
  return cn(
    'clay-press inline-flex select-none items-center justify-center gap-2 rounded-[16px] border-[1.5px] font-bold mkr:rounded-[14px] mkr:border-[2.5px]',
    'disabled:cursor-not-allowed disabled:border-disabled-edge disabled:bg-disabled disabled:text-disabled-ink disabled:shadow-none',
    variants[variant],
    sizes[size],
    block && 'w-full',
    className,
  )
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, StyleProps {}

/** Large, high-contrast button. Touch targets are at least 44–56 px (NFR-15, P8-160). */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, block, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClasses({ variant, size, block }, className)}
      {...props}
    />
  )
})

/** A link styled as a button (one focus stop, valid HTML: no <button> inside <a>). */
export function ButtonLink({ className, variant, size, block, ...props }: LinkProps & StyleProps) {
  return <Link className={buttonClasses({ variant, size, block }, className)} {...props} />
}
