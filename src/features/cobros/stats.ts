import type { ChargeOverview } from '../../types/db'

/** Resumen del mes (montos en centavos de dólar). Canje, exento y anulado no cuentan como ingreso. */
export function monthStats(charges: ChargeOverview[]) {
  const billable = charges.filter((c) => c.status !== 'canje' && c.status !== 'exento' && c.status !== 'anulado' && c.status !== 'por_revisar')
  return {
    expectedUsd: billable.reduce((s, c) => s + c.amount_usd_cents, 0),
    collectedUsd: billable.reduce((s, c) => s + c.paid_usd_cents, 0),
    pendingUsd: billable.reduce((s, c) => s + c.balance_usd_cents, 0),
    paidCount: billable.filter((c) => c.status === 'pagado').length,
    pendingCount: billable.filter((c) => (c.status === 'pendiente' || c.status === 'parcial') && !c.is_overdue).length,
    overdueCount: billable.filter((c) => c.is_overdue).length,
    canjeCount: charges.filter((c) => c.status === 'canje').length,
    exentoCount: charges.filter((c) => c.status === 'exento').length,
  }
}
