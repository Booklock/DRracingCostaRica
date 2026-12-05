import { MessageCircle } from 'lucide-react'
import { Sheet } from '../../components/ui/Sheet'
import { buttonClass } from '../../components/ui/Button'
import { EmptyState, LoadingBlock } from '../../components/ui/Card'
import { formatMoney } from '../../lib/money'
import { useSettings } from '../../lib/settings'
import { pilotName } from '../../types/db'
import { useOutstanding } from './api'
import { chargeSubtitle } from './ChargeRow'
import { reminderLink } from './reminder'

/** Lista de pendientes con un botón de WhatsApp por cada uno (WhatsApp no permite envíos masivos). */
export function ReminderSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isLoading } = useOutstanding()
  const { data: settings } = useSettings()
  return (
    <Sheet open={open} onClose={onClose} title="Recordar pendientes">
      <p className="mb-3 text-sm text-muted">Toque “Enviar” en cada uno: se abre WhatsApp con el mensaje ya escrito.</p>
      {isLoading ? (
        <LoadingBlock />
      ) : !data?.length ? (
        <EmptyState title="¡Todo al día!">No hay cobros pendientes.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.map((c) => {
            const link = reminderLink(c, settings)
            return (
              <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-white p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{pilotName(c) || c.account_name}</p>
                  <p className={`truncate text-[13px] ${c.is_overdue ? 'text-accent-dark' : 'text-muted'}`}>{chargeSubtitle(c)}</p>
                  <p className="text-sm font-bold">{formatMoney(c.balance_cents, c.currency)}</p>
                </div>
                {link ? (
                  <a href={link} target="_blank" rel="noreferrer" className={buttonClass('dark', 'shrink-0')} aria-label={`Enviar recordatorio a ${c.account_name}`}>
                    <MessageCircle size={18} /> Enviar
                  </a>
                ) : (
                  <span className="shrink-0 text-xs text-muted">Sin WhatsApp</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Sheet>
  )
}
