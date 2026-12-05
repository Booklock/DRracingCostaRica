import { useState, type FormEvent } from 'react'
import { Camera, Check } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Choice, TextInput } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { centsToInput, convertCents, formatMoney, parseMoney, type Currency } from '../../lib/money'
import { todayCR } from '../../lib/dates'
import { errorMessage } from '../../lib/supabase'
import { useSettings } from '../../lib/settings'
import { PAYMENT_METHOD_LABEL, pilotName, type ChargeOverview, type PaymentMethod } from '../../types/db'
import { useRegisterPayment } from './api'

const METHODS: PaymentMethod[] = ['sinpe', 'transferencia', 'efectivo', 'canje']

export function PaymentForm({ charge, onDone }: { charge: ChargeOverview; onDone: () => void }) {
  const { data: settings } = useSettings()
  const toast = useToast()
  const register = useRegisterPayment()
  const defaultRate = Number(charge.exchange_rate) || settings?.exchange_rate || 450

  const [currency, setCurrency] = useState<Currency>(charge.currency)
  const [rateText, setRateText] = useState(String(settings?.exchange_rate ?? defaultRate))
  const [amountText, setAmountText] = useState(centsToInput(charge.balance_cents))
  const [method, setMethod] = useState<PaymentMethod>('sinpe')
  const [paidOn, setPaidOn] = useState(todayCR())
  const [reference, setReference] = useState('')
  const [receipt, setReceipt] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)

  const rate = Number(rateText.replace(',', '.')) || defaultRate
  const amount = parseMoney(amountText)
  const inChargeCurrency = amount != null ? convertCents(amount, currency, charge.currency, rate) : null
  const remaining = inChargeCurrency != null ? charge.balance_cents - inChargeCurrency : null

  function switchCurrency(c: Currency) {
    if (c === currency) return
    const cur = parseMoney(amountText)
    if (cur != null) setAmountText(centsToInput(convertCents(cur, currency, c, rate)))
    setCurrency(c)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (amount == null || amount <= 0) return setError('Escriba un monto válido, por ejemplo 750 o 337.500')
    try {
      await register.mutateAsync({
        charge,
        amount_cents: amount,
        currency,
        exchange_rate: rate,
        method,
        paid_on: paidOn,
        reference: reference.trim() || null,
        notes: null,
        receipt,
      })
      toast(`Pago de ${formatMoney(amount, currency)} registrado`)
      onDone()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="rounded-2xl bg-white p-4">
        <p className="text-sm text-muted">{pilotName(charge) || charge.account_name}</p>
        <p className="font-semibold">{charge.description}</p>
        <p className="mt-1 text-sm">
          Saldo pendiente: <strong>{formatMoney(charge.balance_cents, charge.currency)}</strong>
        </p>
      </div>

      <Choice label="Moneda del pago" value={currency} onChange={switchCurrency} options={[{ value: 'USD', label: 'Dólares $' }, { value: 'CRC', label: 'Colones ₡' }]} />

      <TextInput
        label={`Monto recibido (${currency === 'USD' ? '$' : '₡'})`}
        inputMode="decimal"
        value={amountText}
        onChange={(e) => setAmountText(e.target.value)}
        error={error}
        hint={
          remaining != null && remaining > 0
            ? `Abono parcial: quedaría un saldo de ${formatMoney(remaining, charge.currency)}`
            : currency !== charge.currency && inChargeCurrency != null
              ? `Equivale a ${formatMoney(inChargeCurrency, charge.currency)}`
              : undefined
        }
        className="text-xl font-bold"
      />

      {currency !== charge.currency && (
        <TextInput label="Tipo de cambio (₡ por $1)" inputMode="decimal" value={rateText} onChange={(e) => setRateText(e.target.value)} />
      )}

      <Choice label="¿Cómo pagó?" value={method} onChange={setMethod} options={METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} />

      <TextInput label="Fecha del pago" type="date" value={paidOn} max={todayCR()} onChange={(e) => setPaidOn(e.target.value)} />

      {method !== 'efectivo' && method !== 'canje' && (
        <TextInput label="Número de comprobante (opcional)" value={reference} onChange={(e) => setReference(e.target.value)} />
      )}

      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[#BDBDBD] bg-white px-4 py-3">
        {receipt ? <Check size={20} className="text-ok" /> : <Camera size={20} className="text-accent" />}
        <span className="flex-1 text-[15px] font-semibold">{receipt ? receipt.name : 'Adjuntar foto del comprobante (opcional)'}</span>
        <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
      </label>

      <Button type="submit" loading={register.isPending} block className="min-h-13 text-base">
        Guardar pago
      </Button>
    </form>
  )
}
