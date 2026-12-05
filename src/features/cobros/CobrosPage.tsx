import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, MessageCircle, Wallet } from 'lucide-react'
import { PageHeader } from '../../components/layout/AppShell'
import { Button } from '../../components/ui/Button'
import { EmptyState, ErrorBlock, LoadingBlock } from '../../components/ui/Card'
import { formatMoney } from '../../lib/money'
import { addMonths, monthLabel, monthStart, todayCR } from '../../lib/dates'
import { errorMessage } from '../../lib/supabase'
import { pilotName, type ChargeOverview } from '../../types/db'
import { useMonthCharges, useOutstanding } from './api'
import { ChargeRow } from './ChargeRow'
import { ChargeSheet } from './ChargeSheet'
import { PayPickerSheet } from './PayPickerSheet'
import { ReminderSheet } from './ReminderSheet'
import { monthStats } from './stats'

type Filter = 'todos' | 'pendientes' | 'atrasados' | 'pagados' | 'otros'

export function CobrosPage() {
  const [params, setParams] = useSearchParams()
  const month = params.get('mes') ?? monthStart(todayCR())
  const filter = (params.get('ver') as Filter) ?? 'todos'
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<ChargeOverview | null>(null)
  const [reminders, setReminders] = useState(false)
  const [picker, setPicker] = useState(false)

  const monthQ = useMonthCharges(month)
  const outstandingQ = useOutstanding()
  const all = monthQ.data ?? []
  const stats = monthStats(all)
  const overdueAll = (outstandingQ.data ?? []).filter((c) => c.is_overdue)

  const list = useMemo(() => {
    let l: ChargeOverview[]
    switch (filter) {
      case 'pendientes': l = all.filter((c) => c.status === 'pendiente' || c.status === 'parcial'); break
      case 'atrasados': l = overdueAll; break
      case 'pagados': l = all.filter((c) => c.status === 'pagado'); break
      case 'otros': l = all.filter((c) => c.status === 'canje' || c.status === 'exento'); break
      default: l = all
    }
    const term = q.trim().toLowerCase()
    return term ? l.filter((c) => `${pilotName(c)} ${c.account_name}`.toLowerCase().includes(term)) : l
  }, [filter, all, overdueAll, q])

  function set(key: string, value: string) {
    const next = new URLSearchParams(params)
    next.set(key, value)
    setParams(next, { replace: true })
  }

  const chips: { id: Filter; label: string; n: number }[] = [
    { id: 'todos', label: 'Todos', n: all.length },
    { id: 'pendientes', label: 'Pendientes', n: all.filter((c) => c.status === 'pendiente' || c.status === 'parcial').length },
    { id: 'atrasados', label: 'Atrasados', n: overdueAll.length },
    { id: 'pagados', label: 'Pagados', n: stats.paidCount },
    { id: 'otros', label: 'Canje / exento', n: stats.canjeCount + stats.exentoCount },
  ]

  return (
    <>
      <PageHeader title="Cobros">
        <div className="flex items-center justify-between">
          <button onClick={() => set('mes', addMonths(month, -1))} className="flex size-11 items-center justify-center rounded-full hover:bg-white/10" aria-label="Mes anterior">
            <ChevronLeft />
          </button>
          <span className="font-display text-xl font-bold capitalize">{monthLabel(month)}</span>
          <button onClick={() => set('mes', addMonths(month, 1))} className="flex size-11 items-center justify-center rounded-full hover:bg-white/10" aria-label="Mes siguiente">
            <ChevronRight />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-ink-2 p-3">
            <p className="text-xs text-[#BDBDBD]">Cobrado</p>
            <p className="font-display text-2xl font-bold">{formatMoney(stats.collectedUsd)}</p>
          </div>
          <div className="rounded-2xl bg-ink-2 p-3">
            <p className="text-xs text-[#BDBDBD]">Pendiente</p>
            <p className="font-display text-2xl font-bold">{formatMoney(stats.pendingUsd)}</p>
          </div>
        </div>
      </PageHeader>

      <div className="flex flex-col gap-3 px-4 py-4">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filtrar cobros">
          {chips.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={filter === c.id}
              onClick={() => set('ver', c.id)}
              className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${filter === c.id ? 'bg-ink text-white' : 'bg-white text-ink'}`}
            >
              {c.label} {c.n}
            </button>
          ))}
        </div>

        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar piloto o responsable" aria-label="Buscar" className="min-h-12 rounded-xl border border-[#D9D9D6] bg-white px-3.5 text-base" />

        {filter === 'atrasados' && <p className="text-sm text-muted">Muestra todo lo atrasado, de cualquier mes.</p>}

        {monthQ.isLoading ? (
          <LoadingBlock />
        ) : monthQ.error ? (
          <ErrorBlock message={errorMessage(monthQ.error)} onRetry={() => monthQ.refetch()} />
        ) : !list.length ? (
          <EmptyState title="Sin cobros">
            {filter === 'todos' ? 'No hay mensualidades para este mes. Se generan automáticamente; también puede generarlas desde “Más”.' : 'No hay cobros en esta lista.'}
          </EmptyState>
        ) : (
          <div className="overflow-hidden rounded-2xl bg-white">
            {list.map((c) => (
              <ChargeRow key={c.id} c={c} onClick={() => setSelected(c)} />
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button variant="dark" icon={<MessageCircle size={18} />} onClick={() => setReminders(true)}>
            Recordar
          </Button>
          <Button icon={<Wallet size={18} />} onClick={() => setPicker(true)}>
            Registrar pago
          </Button>
        </div>
      </div>

      <ChargeSheet charge={selected} onClose={() => setSelected(null)} />
      <ReminderSheet open={reminders} onClose={() => setReminders(false)} />
      <PayPickerSheet open={picker} onClose={() => setPicker(false)} />
    </>
  )
}
