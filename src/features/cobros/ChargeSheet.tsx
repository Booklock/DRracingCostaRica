import { useEffect, useState } from 'react'
import { Ban, MessageCircle, RotateCcw, Wallet } from 'lucide-react'
import { Sheet } from '../../components/ui/Sheet'
import { Button, buttonClass } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useToast } from '../../components/ui/Toast'
import { formatMoney } from '../../lib/money'
import { longDate } from '../../lib/dates'
import { errorMessage } from '../../lib/supabase'
import { useSettings } from '../../lib/settings'
import { pilotName, type ChargeOverview } from '../../types/db'
import { useSetChargeStatus } from './api'
import { PaymentForm } from './PaymentForm'
import { reminderLink } from './reminder'

/** Detalle de un cobro con sus acciones: registrar pago, recordar por WhatsApp, anular. */
export function ChargeSheet({ charge, onClose, startWithPayment = false }: { charge: ChargeOverview | null; onClose: () => void; startWithPayment?: boolean }) {
  const [mode, setMode] = useState<'detail' | 'pay'>('detail')
  const { data: settings } = useSettings()
  const setStatus = useSetChargeStatus()
  const toast = useToast()

  useEffect(() => {
    setMode(startWithPayment ? 'pay' : 'detail')
  }, [charge?.id, startWithPayment])

  if (!charge) return null
  const payable = charge.status === 'pendiente' || charge.status === 'parcial' || charge.status === 'canje'
  const remindable = charge.status === 'pendiente' || charge.status === 'parcial' || charge.status === 'exento'
  const wa = reminderLink(charge, settings)

  async function changeStatus(status: 'anulado' | 'pendiente') {
    if (status === 'anulado' && !confirm('¿Anular este cobro? Ya no aparecerá como pendiente.')) return
    try {
      await setStatus.mutateAsync({ id: charge!.id, status })
      toast(status === 'anulado' ? 'Cobro anulado' : 'Cobro reactivado')
      onClose()
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  return (
    <Sheet open onClose={onClose} title={mode === 'pay' ? 'Registrar pago' : 'Detalle del cobro'}>
      {mode === 'pay' ? (
        <PaymentForm charge={charge} onDone={onClose} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 rounded-2xl bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-semibold">{pilotName(charge) || charge.account_name}</p>
                <p className="text-sm text-muted">Responsable: {charge.account_name ?? '—'}</p>
              </div>
              <StatusBadge status={charge.display_status} />
            </div>
            <p className="font-semibold">{charge.description}</p>
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-muted">Monto</dt>
              <dd className="text-right font-semibold">{formatMoney(charge.amount_cents, charge.currency)}</dd>
              <dt className="text-muted">Pagado</dt>
              <dd className="text-right">{formatMoney(charge.paid_cents, charge.currency)}</dd>
              <dt className="text-muted">Saldo</dt>
              <dd className="text-right font-bold">{formatMoney(charge.balance_cents, charge.currency)}</dd>
              <dt className="text-muted">Vence</dt>
              <dd className="text-right">{longDate(charge.due_date)}</dd>
            </dl>
          </div>

          {payable && charge.balance_cents > 0 && (
            <Button icon={<Wallet size={18} />} onClick={() => setMode('pay')} block className="min-h-13 text-base">
              Registrar pago
            </Button>
          )}
          {remindable &&
            (wa ? (
              <a href={wa} target="_blank" rel="noreferrer" className={buttonClass('dark', 'w-full min-h-13 text-base')}>
                <MessageCircle size={18} /> {charge.status === 'exento' ? 'Enviar boleta por WhatsApp' : 'Recordar por WhatsApp'}
              </a>
            ) : (
              <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">El responsable no tiene un WhatsApp válido. Agréguelo en el perfil del piloto.</p>
            ))}
          {charge.status === 'anulado' ? (
            <Button variant="outline" icon={<RotateCcw size={18} />} onClick={() => changeStatus('pendiente')} loading={setStatus.isPending}>
              Reactivar cobro
            </Button>
          ) : (
            charge.paid_cents === 0 &&
            charge.status !== 'exento' && (
              <Button variant="danger" icon={<Ban size={18} />} onClick={() => changeStatus('anulado')} loading={setStatus.isPending}>
                Anular cobro
              </Button>
            )
          )}
        </div>
      )}
    </Sheet>
  )
}
