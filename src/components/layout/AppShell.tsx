import type { ReactNode } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { ChevronLeft, Home, Menu, Users, Wallet } from 'lucide-react'

const NAV = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/pilotos', label: 'Pilotos', icon: Users, end: false },
  { to: '/cobros', label: 'Cobros', icon: Wallet, end: false },
  { to: '/mas', label: 'Más', icon: Menu, end: false },
]

export function AppShell() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col bg-bg">
      <main className="flex-1 pb-24">
        <Outlet />
      </main>
      <nav aria-label="Navegación principal" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white">
        <ul className="mx-auto grid max-w-2xl grid-cols-4">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) => `flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${isActive ? 'text-accent' : 'text-[#6B6B6B]'}`}
              >
                {({ isActive }) => (
                  <>
                    <Icon size={24} strokeWidth={isActive ? 2.5 : 2} aria-hidden />
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

/** Encabezado oscuro de cada pantalla. */
export function PageHeader({ title, subtitle, back, action, children }: { title: string; subtitle?: ReactNode; back?: boolean | string; action?: ReactNode; children?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <header className="flex flex-col gap-4 bg-ink px-5 pt-6 pb-5 text-white">
      <div className="flex items-center gap-2">
        {back && (
          <button
            onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))}
            className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
            aria-label="Volver"
          >
            <ChevronLeft size={26} />
          </button>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {subtitle && <span className="text-[13px] text-[#BDBDBD]">{subtitle}</span>}
          <h1 className="truncate font-display text-[28px] leading-tight font-bold tracking-wide">{title}</h1>
        </div>
        {action}
      </div>
      {children}
    </header>
  )
}
