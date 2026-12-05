import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FileImage, MessageCircle, Pencil, Trash2 } from 'lucide-react'
import { PageHeader } from '../../components/layout/AppShell'
import { Button, buttonClass } from '../../components/ui/Button'
import { Card, EmptyState, ErrorBlock, LoadingBlock, SectionTitle } from '../../components/ui/Card'
import { useToast } from '../../components/ui/Toast'
import { formatMoney } from '../../lib/money'
import { daysBetween, longDate, shortDate, todayCR } from '../../lib/dates'
import { errorMessage } from '../../lib/supabase'
import { whatsappLink } from '../../lib/whatsapp'
import { BILLING_MODE_LABEL, PAYMENT_METHOD_LABEL, pilotName, type ChargeOverview, type Payment } from '../../types/db'
import { receiptUrl, useDeletePayment } from '../cobros/api'
import { ChargeRow } from '../cobros/ChargeRow'
import { ChargeSheet } from '../cobros/ChargeSheet'
import { AccountSheet } from './AccountSheet'
import { useAccount, usePilot, usePilotCharges, usePilotPayments } from './api'
import { pilotStatus } from './PilotosPage'

export function PilotoPerfilPage() {
  const { id } = useParams()
  const pilotQ = usePilot(id)
  const chargesQ = usePilotCharges(id)
  const paymentsQ = usePilotPayments(id)
  const accountQ = useAccount(pilotQ.data?.account_id)
  const [tab, setTab] = useState<'cobros' | 'pagos'>('cobros')
  const [selected, setSelected] = useState<ChargeOverview | null>(null)
  const [editAccount, setEditAccount] = useState(false)

  if (pilotQ.isLoading) return <LoadingBlock />
  if (pilotQ.error || !pilotQ.data) return <div className="p-4"><ErrorBlock message={errorMessage(pilotQ.error)} onRetry={() => pilotQ.refetch()} /></div>
  const p = pilotQ.data
  const name = pilotName(p)
  const st = pilotStatus(p)
  const account = accountQ.data
  const wa = whatsappLink(account?.phone, `¡Hola ${account?.name.split(' ')[0] ?? ''}! `)
  const age = p.birthdate ? Math.floor(daysBetween(p.birthdate, todayCR()) / 365.25) : null
  const monthly = p.monthly_override_cents != null ? formatMoney(p.monthly_override_cents, p.monthly_override_currency) : p.plan_price_cents != null ? formatMoney(p.plan_price_cents, p.plan_currency ?? 'USD') : '—'

  return (
    <>
      <PageHeader
        title={name}
        subtitle={[p.categories.join(' · '), p.plan_name, p.kart_number && `#${p.kart_number}`].filter(Boolean).join(' · ') || 'Sin plan'}
        back="/pilotos"
        action={
          <Link to={`/pilotos/${p.id}/editar`} className="flex size-11 items-center justify-center rounded-full hover:bg-white/10" aria-label="Editar piloto">
            <Pencil size={20} />
          </Link>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-ink-2 p-3">
            <p className="text-xs text-[#BDBDBD]">Saldo pendiente</p>
            <p className="font-display text-2xl font-bold">{formatMoney(p.balance_usd_cents)}</p>
            <p className={`text-xs font-semibold ${p.overdue_count ? 'text-[#FF8A93]' : 'text-[#9FE0B0]'}`}>{st.text.split(' · ')[0]}</p>
          </div>
          <div className="rounded-2xl bg-ink-2 p-3">
            <p className="text-xs text-[#BDBDBD]">Mensualidad</p>
            <p className="font-display text-2xl font-bold">{monthly}</p>
            <p className="text-xs text-[#BDBDBD]">Vence el día {p.billing_day}</p>
          </div>
        </div>
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" className={buttonClass('primary', 'w-full')}>
            <MessageCircle size={18} /> WhatsApp a {account?.name.split(' ')[0]}
          </a>
        )}
      </PageHeader>

      <div className="flex flex-col gap-4 px-4 py-4">
        {!p.active && <p className="rounded-xl bg-warn-soft p-3 text-sm font-semibold text-warn">Piloto inactivo: no se le generan mensualidades.</p>}

        <Card className="p-4">
          <SectionTitle action={<Button variant="ghost" onClick={() => setEditAccount(true)} icon={<Pencil size={16} />}>Editar</Button>}>Responsable del pago</SectionTitle>
          {account ? (
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
              <dt className="text-muted">Nombre</dt>
              <dd className="font-semibold">{account.name} {account.relationship && <span className="font-normal text-muted">({account.relationship})</span>}</dd>
              <dt className="text-muted">WhatsApp</dt>
              <dd>{account.phone ?? <span className="text-accent-dark">Falta</span>}</dd>
              <dt className="text-muted">Correo</dt>
              <dd className="break-all">{account.email ?? '—'}</dd>
            </dl>
          ) : (
            <LoadingBlock />
          )}
        </Card>

        <Card className="p-4">
          <SectionTitle>Plan</SectionTitle>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
            <dt className="text-muted">Plan</dt>
            <dd>{p.plan_name ?? '—'}</dd>
            <dt className="text-muted">Tipo</dt>
            <dd className="capitalize">{p.pilot_type}</dd>
            <dt className="text-muted">Forma de pago</dt>
            <dd>{BILLING_MODE_LABEL[p.billing_mode]}{p.monthly_override_cents != null && ' · tarifa especial'}</dd>
            <dt className="text-muted">Ingresó</dt>
            <dd>{longDate(p.start_date)}</dd>
            {age != null && (
              <>
                <dt className="text-muted">Edad</dt>
                <dd>{age} años{age < 18 && ' (menor)'}</dd>
              </>
            )}
          </dl>
          {p.notes && <p className="mt-3 rounded-xl bg-bg p-3 text-sm">{p.notes}</p>}
        </Card>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1" role="tablist">
          {(['cobros', 'pagos'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-11 rounded-lg text-[15px] font-semibold ${tab === t ? 'bg-ink text-white' : 'text-ink'}`}>
              {t === 'cobros' ? 'Cobros' : 'Pagos recibidos'}
            </button>
          ))}
        </div>

        {tab === 'cobros' ? (
          chargesQ.isLoading ? (
            <LoadingBlock />
          ) : !chargesQ.data?.length ? (
            <EmptyState title="Sin cobros todavía">Las mensualidades se generan automáticamente el día de cobro de cada mes.</EmptyState>
          ) : (
            <div className="overflow-hidden rounded-2xl bg-white">
              {chargesQ.data.map((c) => (
                <ChargeRow key={c.id} c={c} showName={false} onClick={() => setSelected(c)} />
              ))}
            </div>
          )
        ) : paymentsQ.isLoading ? (
          <LoadingBlock />
        ) : !paymentsQ.data?.length ? (
          <EmptyState title="Sin pagos registrados" />
        ) : (
          <ul className="overflow-hidden rounded-2xl bg-white">
            {paymentsQ.data.map((pay) => (
              <PaymentRow key={pay.id} pay={pay} />
            ))}
          </ul>
        )}
      </div>

      <ChargeSheet charge={selected} onClose={() => setSelected(null)} />
      <AccountSheet account={account} open={editAccount} onClose={() => setEditAccount(false)} />
    </>
  )
}

function PaymentRow({ pay }: { pay: Payment }) {
  const del = useDeletePayment()
  const toast = useToast()
  async function openReceipt() {
    const url = await receiptUrl(pay.receipt_path!)
    if (url) window.open(url, '_blank')
    else toast('No se pudo abrir el comprobante', 'error')
  }
  async function remove() {
    if (!confirm(`¿Borrar este pago de ${formatMoney(pay.amount_cents, pay.currency)}? El cobro vuelve a quedar pendiente.`)) return
    try {
      await del.mutateAsync({ id: pay.id, receipt_path: pay.receipt_path })
      toast('Pago borrado')
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }
  return (
    <li className="flex items-center gap-2 border-b border-line px-4 py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{formatMoney(pay.amount_cents, pay.currency)}</p>
        <p className="text-[13px] text-muted">
          {shortDate(pay.paid_on)} · {PAYMENT_METHOD_LABEL[pay.method]}
          {pay.reference && ` · ${pay.reference}`}
        </p>
      </div>
      {pay.receipt_path && (
        <button onClick={openReceipt} className="flex size-11 items-center justify-center rounded-full hover:bg-black/5" aria-label="Ver comprobante">
          <FileImage size={20} />
        </button>
      )}
      <button onClick={remove} disabled={del.isPending} className="flex size-11 items-center justify-center rounded-full text-accent hover:bg-accent-soft" aria-label="Borrar pago">
        <Trash2 size={20} />
      </button>
    </li>
  )
}
