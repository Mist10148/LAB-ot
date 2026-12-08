import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary:
    'bg-gradient-to-b from-brand-600 to-brand-700 text-white shadow-soft hover:from-brand-500 hover:to-brand-700 active:to-brand-800 dark:from-sun-300 dark:to-sun-400 dark:text-brand-950 dark:hover:from-sun-200',
  secondary:
    'bg-sun-300 text-brand-950 shadow-soft hover:bg-sun-400 active:bg-sun-500 dark:bg-sun-300',
  outline:
    'border-2 border-line bg-surface text-ink hover:border-brand-400 hover:bg-brand-50 dark:hover:border-sun-400 dark:hover:bg-surface-2',
  ghost: 'text-ink-muted hover:bg-surface-2 hover:text-ink',
  danger: 'bg-danger text-white shadow-soft hover:opacity-90',
  success: 'bg-ok text-white shadow-soft hover:opacity-90',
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
    'inline-flex select-none items-center justify-center gap-2 rounded-2xl font-semibold transition-[background-color,transform,box-shadow] duration-150 active:scale-[0.98]',
    'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sun-400/60',
    'disabled:cursor-not-allowed disabled:opacity-50',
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
