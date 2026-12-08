import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success'
type Size = 'sm' | 'md' | 'lg'

/* Field Kit (F2DS, Components): a 2.5 px outline and a solid offset shadow. Filled buttons
   sink 3 px into their shadow when pressed; one filled button per screen. */
const PRESS =
  'shadow-drop enabled:active:translate-x-[3px] enabled:active:translate-y-[3px] enabled:active:shadow-drop-press [&:is(a):active]:translate-x-[3px] [&:is(a):active]:translate-y-[3px] [&:is(a):active]:shadow-drop-press'

const variants: Record<Variant, string> = {
  primary: cn('border-edge bg-brand-600 text-white hover:bg-brand-700', PRESS),
  secondary: cn('border-edge bg-sun-300 text-brand-950 hover:bg-sun-200', PRESS),
  outline: 'border-edge bg-surface text-ink hover:bg-surface-2',
  ghost: 'border-transparent text-ink-muted hover:bg-surface-2 hover:text-ink',
  danger: cn('border-edge bg-danger text-white hover:brightness-95', PRESS),
  success: cn('border-edge bg-ok text-white hover:brightness-95', PRESS),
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
    'inline-flex select-none items-center justify-center gap-2 rounded-[14px] border-[2.5px] font-bold transition-[background-color,translate,box-shadow] duration-[120ms] ease-out',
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
