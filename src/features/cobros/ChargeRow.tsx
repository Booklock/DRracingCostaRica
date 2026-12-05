import { ChevronRight } from 'lucide-react'
import { Avatar } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { formatMoney } from '../../lib/money'
import { shortDate } from '../../lib/dates'
import { initials, pilotName, type ChargeOverview } from '../../types/db'

export function chargeSubtitle(c: ChargeOverview): string {
  if (c.display_status === 'atrasado') return `Atrasado ${c.days_overdue} ${c.days_overdue === 1 ? 'día' : 'días'} · vencía el ${shortDate(c.due_date)}`
  if (c.status === 'pagado') return `Pagado · ${c.description}`
  if (c.status === 'canje' || c.status === 'exento') return c.description
  return `Vence el ${shortDate(c.due_date)} · ${c.description}`
}

export function ChargeRow({ c, onClick, showName = true }: { c: ChargeOverview; onClick: () => void; showName?: boolean }) {
  const name = pilotName(c) || c.account_name || 'Sin nombre'
  const late = c.display_status === 'atrasado'
  const shownAmount = c.status === 'pendiente' || c.status === 'parcial' ? c.balance_cents : c.amount_cents
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0 active:bg-black/5">
      {showName && <Avatar text={initials(name)} tone={late ? 'danger' : 'neutral'} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-semibold">{showName ? name : c.description}</span>
        <span className={`truncate text-[13px] ${late ? 'text-accent-dark' : 'text-muted'}`}>{showName ? chargeSubtitle(c) : `${shortDate(c.due_date)}`}</span>
      </div>
      <div className="flex flex-col items-end gap-1">
        <span className="text-[15px] font-bold">{formatMoney(shownAmount, c.currency)}</span>
        <StatusBadge status={c.display_status} />
      </div>
      <ChevronRight size={18} className="shrink-0 text-[#B0B0B0]" aria-hidden />
    </button>
  )
}
