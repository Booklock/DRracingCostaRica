import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Variant = 'primary' | 'dark' | 'outline' | 'ghost' | 'danger'

const base =
  'inline-flex items-center justify-center gap-2 rounded-xl px-4 min-h-11 font-semibold text-[15px] transition active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none select-none'
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:bg-accent-dark',
  dark: 'bg-ink text-white hover:bg-ink-2',
  outline: 'bg-white text-ink border border-line hover:border-ink/30',
  ghost: 'bg-transparent text-ink hover:bg-black/5',
  danger: 'bg-white text-accent border border-accent/40 hover:bg-accent-soft',
}

export function buttonClass(variant: Variant = 'primary', extra = '') {
  return `${base} ${variants[variant]} ${extra}`
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  loading?: boolean
  icon?: ReactNode
  block?: boolean
}

export function Button({ variant = 'primary', loading, icon, block, className = '', children, disabled, ...rest }: Props) {
  return (
    <button
      type="button"
      className={buttonClass(variant, `${block ? 'w-full' : ''} ${className}`)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  )
}

export function LinkButton({ to, variant = 'primary', icon, block, className = '', children }: { to: string; variant?: Variant; icon?: ReactNode; block?: boolean; className?: string; children: ReactNode }) {
  return (
    <Link to={to} className={buttonClass(variant, `${block ? 'w-full' : ''} ${className}`)}>
      {icon}
      {children}
    </Link>
  )
}

export function Spinner({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />
}
