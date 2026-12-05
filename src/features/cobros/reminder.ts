import { formatMoney } from '../../lib/money'
import { longDate, todayCR } from '../../lib/dates'
import { whatsappLink } from '../../lib/whatsapp'
import type { ChargeOverview, Settings } from '../../types/db'
import { pilotName } from '../../types/db'

/** Mensaje de recordatorio de cobro, listo para WhatsApp. */
export function reminderMessage(c: ChargeOverview, settings?: Settings | null): string {
  const who = c.account_name?.split(' ')[0] ?? ''
  const pilot = pilotName(c)
  const amount = formatMoney(c.balance_cents, c.currency)
  const concept = c.description.replace(/\s*\((canje|exento)\)$/, '')
  const overdue = c.due_date < todayCR()

  if (c.status === 'exento') {
    return `¡Hola ${who}! Le compartimos la boleta de ${concept.toLowerCase()}${pilot ? ` de ${pilot}` : ''}: este mes está exento de pago. ¡Gracias! — ${settings?.team_name ?? 'DR Racing Costa Rica'}`
  }

  const lines = [
    `¡Hola ${who}! 👋`,
    overdue
      ? `Le recordamos que la ${concept.toLowerCase()}${pilot ? ` de ${pilot}` : ''} venció el ${longDate(c.due_date)} y tiene un saldo pendiente de ${amount}.`
      : `Le recordamos que la ${concept.toLowerCase()}${pilot ? ` de ${pilot}` : ''} por ${amount} vence el ${longDate(c.due_date)}.`,
  ]
  if (settings?.sinpe_number) lines.push(`Puede pagar por SINPE Móvil al ${settings.sinpe_number}${settings.sinpe_name ? ` (${settings.sinpe_name})` : ''}.`)
  if (settings?.bank_account) lines.push(`O por transferencia a la cuenta ${settings.bank_account}.`)
  lines.push('Si ya realizó el pago, por favor envíenos el comprobante por aquí. ¡Muchas gracias!')
  lines.push(`— ${settings?.team_name ?? 'DR Racing Costa Rica'}`)
  return lines.join('\n')
}

export function reminderLink(c: ChargeOverview, settings?: Settings | null): string | null {
  return whatsappLink(c.account_phone, reminderMessage(c, settings))
}
