import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle, UserPlus, Wallet } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { EmptyState, ErrorBlock, LoadingBlock, SectionTitle } from '../../components/ui/Card'
import { formatMoney } from '../../lib/money'
import { MONTHS, monthStart, todayCR, weekdayDate } from '../../lib/dates'
import { errorMessage } from '../../lib/supabase'
import type { ChargeOverview } from '../../types/db'
import { useMonthCharges, useOutstanding } from '../cobros/api'
import { ChargeRow } from '../cobros/ChargeRow'
import { ChargeSheet } from '../cobros/ChargeSheet'
import { PayPickerSheet } from '../cobros/PayPickerSheet'
import { ReminderSheet } from '../cobros/ReminderSheet'
import { monthStats } from '../cobros/stats'

export function InicioPage() {
  const { profile } = useAuth()
  const today = todayCR()
  const month = monthStart(today)
  const monthQ = useMonthCharges(month)
  const outstandingQ = useOutstanding()
  const [picker, setPicker] = useState(false)
  const [reminders, setReminders] = useState(false)
  const [selected, setSelected] = useState<ChargeOverview | null>(null)

  const s = monthStats(monthQ.data ?? [])
  const pct = s.expectedUsd ? Math.min(100, Math.round((s.collectedUsd / s.expectedUsd) * 100)) : 0
  const overdueTotal = (outstandingQ.data ?? []).filter((c) => c.is_overdue).length
  const toCollect = (outstandingQ.data ?? []).slice(0, 5)
  const firstName = profile?.full_name?.split(' ')[0]

  const actions = [
    { label: 'Registrar pago', icon: Wallet, onClick: () => setPicker(true) },
    { label: 'Recordatorio', icon: MessageCircle, onClick: () => setReminders(true) },
    { label: 'Nuevo piloto', icon: UserPlus, to: '/pilotos/nuevo' },
  ]

  return (
    <>
      <header className="flex flex-col gap-4 bg-ink px-5 pt-7 pb-5 text-white">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-[13px] text-[#BDBDBD]">{weekdayDate(today)}</span>
            <h1 className="font-display text-[28px] font-bold tracking-wide">Hola{firstName ? `, ${firstName}` : ''}</h1>
          </div>
          <div aria-hidden className="flex size-11 items-center justify-center rounded-full bg-accent font-display text-lg font-bold">DR</div>
        </div>

        <Link to="/cobros" className="flex flex-col gap-2.5 rounded-2xl bg-ink-2 p-4">
          <span className="text-[13px] text-[#BDBDBD]">Mensualidades de {MONTHS[Number(month.slice(5, 7)) - 1]}</span>
          {monthQ.isLoading ? (
            <span className="h-12" />
          ) : (
            <div className="flex items-baseline gap-2">
              <span className="font-display text-[40px] leading-none font-bold">{formatMoney(s.collectedUsd)}</span>
              <span className="text-sm text-[#BDBDBD]">de {formatMoney(s.expectedUsd)} cobrado</span>
            </div>
          )}
          <div className="h-2 overflow-hidden rounded bg-[#3A3A3A]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Porcentaje cobrado">
            <div className="h-2 bg-accent" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex justify-between text-[13px] text-[#D6D6D6]">
            <span>{s.paidCount} pagaron</span>
            <span>
              {s.pendingCount} pendientes · {overdueTotal} {overdueTotal === 1 ? 'atrasado' : 'atrasados'}
            </span>
          </div>
        </Link>
      </header>

      <div className="flex flex-col gap-5 px-4 py-4">
        <div className="grid grid-cols-3 gap-2">
          {actions.map((a) => {
            const inner = (
              <>
                <a.icon size={24} className="text-accent" aria-hidden />
                {a.label}
              </>
            )
            const cls = 'flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-white px-1 py-3 text-[13px] font-semibold text-ink active:scale-[.98]'
            return a.to ? (
              <Link key={a.label} to={a.to} className={cls}>
                {inner}
              </Link>
            ) : (
              <button key={a.label} onClick={a.onClick} className={cls}>
                {inner}
              </button>
            )
          })}
        </div>

        <section className="flex flex-col gap-2">
          <SectionTitle
            action={
              <Link to="/cobros?ver=pendientes" className="flex min-h-11 items-center text-sm font-semibold text-accent">
                Ver todo
              </Link>
            }
          >
            Por cobrar
          </SectionTitle>
          {outstandingQ.isLoading ? (
            <LoadingBlock />
          ) : outstandingQ.error ? (
            <ErrorBlock message={errorMessage(outstandingQ.error)} onRetry={() => outstandingQ.refetch()} />
          ) : !toCollect.length ? (
            <EmptyState title="¡Todo al día!">No hay cobros pendientes.</EmptyState>
          ) : (
            <div className="overflow-hidden rounded-2xl bg-white">
              {toCollect.map((c) => (
                <ChargeRow key={c.id} c={c} onClick={() => setSelected(c)} />
              ))}
            </div>
          )}
        </section>

        <p className="rounded-2xl bg-white p-4 text-sm text-muted">📅 El calendario de eventos llega en la etapa 3.</p>
      </div>

      <PayPickerSheet open={picker} onClose={() => setPicker(false)} />
      <ReminderSheet open={reminders} onClose={() => setReminders(false)} />
      <ChargeSheet charge={selected} onClose={() => setSelected(null)} />
    </>
  )
}
