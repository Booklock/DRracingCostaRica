import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { PageHeader } from '../../components/layout/AppShell'
import { LinkButton } from '../../components/ui/Button'
import { Avatar, EmptyState, ErrorBlock, LoadingBlock } from '../../components/ui/Card'
import { formatMoney } from '../../lib/money'
import { errorMessage } from '../../lib/supabase'
import { initials, pilotName, type PilotOverview } from '../../types/db'
import { usePilots } from './api'

export function pilotStatus(p: PilotOverview): { text: string; tone: string } {
  if (!p.active) return { text: 'Inactivo', tone: 'text-muted' }
  if (p.overdue_count > 0) return { text: `Atrasado · debe ${formatMoney(p.balance_usd_cents)}`, tone: 'text-accent-dark' }
  if (p.balance_usd_cents > 0) return { text: `Pendiente · ${formatMoney(p.balance_usd_cents)}`, tone: 'text-warn' }
  if (p.billing_mode === 'exento') return { text: 'Exento', tone: 'text-muted' }
  if (p.billing_mode === 'canje') return { text: 'Canje · al día', tone: 'text-ok' }
  return { text: 'Al día', tone: 'text-ok' }
}

export function PilotosPage() {
  const { data, isLoading, error, refetch } = usePilots()
  const [q, setQ] = useState('')
  const [showInactive, setShowInactive] = useState(false)

  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (data ?? [])
      .filter((p) => showInactive || p.active)
      .filter((p) => !term || `${pilotName(p)} ${p.account_name} ${p.kart_number ?? ''} ${p.categories.join(' ')}`.toLowerCase().includes(term))
  }, [data, q, showInactive])

  const activeCount = (data ?? []).filter((p) => p.active).length

  return (
    <>
      <PageHeader title="Pilotos" subtitle={`${activeCount} activos`} action={<LinkButton to="/pilotos/nuevo" icon={<Plus size={18} />}>Nuevo</LinkButton>}>
        <label className="flex min-h-12 items-center gap-2 rounded-xl bg-ink-2 px-3">
          <Search size={18} className="text-[#BDBDBD]" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, categoría o número" aria-label="Buscar piloto" className="flex-1 bg-transparent text-base text-white placeholder:text-[#9A9A9A] outline-none" />
        </label>
      </PageHeader>

      <div className="flex flex-col gap-3 px-4 py-4">
        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock message={errorMessage(error)} onRetry={() => refetch()} />
        ) : !data?.length ? (
          <EmptyState title="Todavía no hay pilotos" action={<LinkButton to="/pilotos/nuevo" icon={<Plus size={18} />}>Agregar el primer piloto</LinkButton>}>
            Agregue a cada piloto con su plan y la persona responsable del pago.
          </EmptyState>
        ) : !list.length ? (
          <EmptyState title="Sin resultados">No hay pilotos que coincidan con la búsqueda.</EmptyState>
        ) : (
          <ul className="overflow-hidden rounded-2xl bg-white">
            {list.map((p) => {
              const st = pilotStatus(p)
              const name = pilotName(p)
              return (
                <li key={p.id} className="border-b border-line last:border-0">
                  <Link to={`/pilotos/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-black/5">
                    <Avatar text={initials(name)} tone={p.overdue_count ? 'danger' : 'neutral'} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-semibold">
                        {name} {p.kart_number && <span className="text-muted">#{p.kart_number}</span>}
                      </span>
                      <span className="truncate text-[13px] text-muted">
                        {[p.categories.join(' · '), p.plan_name?.replace('Plan ', '')].filter(Boolean).join(' · ') || 'Sin plan'}
                      </span>
                      <span className={`text-[13px] font-semibold ${st.tone}`}>{st.text}</span>
                    </div>
                    <ChevronRight size={18} className="text-[#B0B0B0]" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        {(data ?? []).some((p) => !p.active) && (
          <button onClick={() => setShowInactive((v) => !v)} className="min-h-11 text-sm font-semibold text-accent">
            {showInactive ? 'Ocultar inactivos' : 'Mostrar inactivos'}
          </button>
        )}
      </div>
    </>
  )
}
