import type { ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white ${className}`}>{children}</div>
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="font-display text-xl font-bold">{children}</h2>
      {action}
    </div>
  )
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-white px-6 py-10 text-center">
      <p className="font-display text-xl font-bold">{title}</p>
      {children && <p className="text-sm text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Avatar({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'danger' | 'accent' }) {
  const tones = {
    neutral: 'bg-[#EDEDED] text-ink',
    danger: 'bg-accent-soft text-accent-dark',
    accent: 'bg-accent text-white',
  }
  return (
    <div aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${tones[tone]}`}>
      {text}
    </div>
  )
}

export function LoadingBlock({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-muted">
      <span className="inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent" />
      {label}
    </div>
  )
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl bg-accent-soft p-4 text-sm text-accent-dark">
      <p className="font-semibold">No se pudo cargar la información.</p>
      <p>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 min-h-11 font-semibold underline">
          Intentar de nuevo
        </button>
      )}
    </div>
  )
}
