import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/layout/AppShell'
import { Button } from '../../components/ui/Button'
import { ErrorBlock, LoadingBlock } from '../../components/ui/Card'
import { Choice, MultiChoice, SelectInput, TextArea, TextInput } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { centsToInput, formatMoney, parseMoney, type Currency } from '../../lib/money'
import { daysBetween, todayCR } from '../../lib/dates'
import { errorMessage } from '../../lib/supabase'
import { usePlans } from '../../lib/settings'
import { CATEGORIES, type BillingMode, type PilotCategory, type PilotType } from '../../types/db'
import { useAccounts, usePilot, useSavePilot } from './api'

const RELATIONSHIPS = ['El mismo piloto', 'Madre', 'Padre', 'Encargado/a', 'Otro']

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-white p-4">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      {children}
    </section>
  )
}

export function PilotoFormPage() {
  const { id } = useParams()
  const editing = !!id
  const navigate = useNavigate()
  const toast = useToast()
  const pilotQ = usePilot(id)
  const plansQ = usePlans()
  const accountsQ = useAccounts()
  const save = useSavePilot()

  // Piloto
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [kartNumber, setKartNumber] = useState('')
  const [categories, setCategories] = useState<PilotCategory[]>([])
  const [pilotType, setPilotType] = useState<PilotType>('recreativo')
  const [birthdate, setBirthdate] = useState('')
  const [pilotPhone, setPilotPhone] = useState('')
  const [pilotEmail, setPilotEmail] = useState('')
  const [notes, setNotes] = useState('')
  // Plan y cobro
  const [planId, setPlanId] = useState<string>('')
  const [billingMode, setBillingMode] = useState<BillingMode>('normal')
  const [hasOverride, setHasOverride] = useState(false)
  const [overrideText, setOverrideText] = useState('')
  const [overrideCurrency, setOverrideCurrency] = useState<Currency>('USD')
  const [startDate, setStartDate] = useState(todayCR())
  const [billingDay, setBillingDay] = useState(String(Math.min(Number(todayCR().slice(8)), 28)))
  const [billingDayTouched, setBillingDayTouched] = useState(false)
  const [active, setActive] = useState(true)
  // Responsable
  const [accountMode, setAccountMode] = useState<'nuevo' | 'existente'>('nuevo')
  const [accountId, setAccountId] = useState('')
  const [accName, setAccName] = useState('')
  const [accPhone, setAccPhone] = useState('')
  const [accEmail, setAccEmail] = useState('')
  const [relationship, setRelationship] = useState('El mismo piloto')
  const [error, setError] = useState<string | null>(null)

  // Cargar datos al editar
  useEffect(() => {
    const p = pilotQ.data
    if (!p) return
    setFirstName(p.first_name)
    setLastName(p.last_name)
    setKartNumber(p.kart_number ?? '')
    setCategories(p.categories)
    setPilotType(p.pilot_type)
    setBirthdate(p.birthdate ?? '')
    setPilotPhone(p.phone ?? '')
    setPilotEmail(p.email ?? '')
    setNotes(p.notes ?? '')
    setPlanId(p.plan_item_id ?? '')
    setBillingMode(p.billing_mode)
    setHasOverride(p.monthly_override_cents != null)
    setOverrideText(p.monthly_override_cents != null ? centsToInput(p.monthly_override_cents) : '')
    setOverrideCurrency(p.monthly_override_currency)
    setStartDate(p.start_date)
    setBillingDay(String(p.billing_day))
    setBillingDayTouched(true)
    setActive(p.active)
    setAccountMode('existente')
    setAccountId(p.account_id)
  }, [pilotQ.data])

  // Plan por defecto
  useEffect(() => {
    if (!editing && !planId && plansQ.data?.length) setPlanId(plansQ.data.find((x) => x.code === 'plan_recreativo')?.id ?? plansQ.data[0].id)
  }, [plansQ.data, editing, planId])

  function onStartDate(v: string) {
    setStartDate(v)
    if (!billingDayTouched && v) setBillingDay(String(Math.min(Number(v.slice(8)), 28)))
  }

  const plan = plansQ.data?.find((x) => x.id === planId)
  const isMinor = birthdate ? daysBetween(birthdate, todayCR()) < 18 * 365.25 : false
  const sameAsPilot = relationship === 'El mismo piloto'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!firstName.trim()) return setError('Falta el nombre del piloto.')
    const day = Number(billingDay)
    if (!Number.isInteger(day) || day < 1 || day > 28) return setError('El día de cobro debe ser un número del 1 al 28.')
    let override: number | null = null
    if (hasOverride) {
      override = parseMoney(overrideText)
      if (override == null) return setError('Escriba la tarifa especial, por ejemplo 975.')
    }
    if (billingMode !== 'exento' && !planId && override == null) return setError('Elija un plan o una tarifa especial.')
    if (accountMode === 'existente' && !accountId) return setError('Elija la persona responsable del pago.')
    if (accountMode === 'nuevo' && !sameAsPilot && !accName.trim()) return setError('Falta el nombre de la persona responsable.')

    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim()
    try {
      const pilotId = await save.mutateAsync({
        id,
        categories,
        pilot: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          kart_number: kartNumber.trim() || null,
          birthdate: birthdate || null,
          phone: pilotPhone.trim() || null,
          email: pilotEmail.trim() || null,
          pilot_type: pilotType,
          plan_item_id: planId || null,
          monthly_override_cents: override,
          monthly_override_currency: overrideCurrency,
          billing_mode: billingMode,
          start_date: startDate,
          billing_day: day,
          active,
          notes: notes.trim() || null,
        },
        account:
          accountMode === 'existente'
            ? { id: accountId }
            : {
                new: {
                  name: sameAsPilot ? fullName : accName.trim(),
                  phone: (sameAsPilot ? accPhone || pilotPhone : accPhone).trim() || null,
                  email: (sameAsPilot ? accEmail || pilotEmail : accEmail).trim() || null,
                  relationship,
                },
              },
      })
      toast(editing ? 'Cambios guardados' : `${firstName} fue agregado`)
      navigate(`/pilotos/${pilotId}`, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  if (editing && pilotQ.isLoading) return <LoadingBlock />
  if (editing && pilotQ.error) return <ErrorBlock message={errorMessage(pilotQ.error)} />

  return (
    <>
      <PageHeader title={editing ? 'Editar piloto' : 'Nuevo piloto'} back />
      <form onSubmit={submit} className="flex flex-col gap-4 px-4 py-4">
        <Section title="Piloto">
          <TextInput label="Nombre" required value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="off" />
          <TextInput label="Apellidos" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="off" />
          <MultiChoice label="Categorías (puede elegir varias)" values={categories} onChange={setCategories} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
          <Choice label="Tipo" value={pilotType} onChange={setPilotType} options={[{ value: 'campeonato', label: 'Campeonato' }, { value: 'recreativo', label: 'Recreativo' }]} />
          <TextInput label="Número del kart (opcional)" value={kartNumber} onChange={(e) => setKartNumber(e.target.value)} inputMode="numeric" />
          <TextInput label="Fecha de nacimiento (opcional)" type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} hint={isMinor ? 'Es menor de edad: registre abajo a la persona encargada.' : undefined} />
          <TextInput label="WhatsApp del piloto (opcional)" type="tel" inputMode="tel" value={pilotPhone} onChange={(e) => setPilotPhone(e.target.value)} placeholder="8888 8888" />
          <TextInput label="Correo del piloto (opcional)" type="email" inputMode="email" value={pilotEmail} onChange={(e) => setPilotEmail(e.target.value)} />
        </Section>

        <Section title="Plan y cobro">
          <Choice label="Plan" value={planId} onChange={setPlanId} options={(plansQ.data ?? []).map((p) => ({ value: p.id, label: `${p.name.replace('Plan ', '')} ${formatMoney(p.price_cents, p.currency)}` }))} />
          <Choice
            label="Forma de pago"
            value={billingMode}
            onChange={setBillingMode}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'canje', label: 'Canje' },
              { value: 'exento', label: 'Exento' },
            ]}
          />
          <p className="-mt-2 text-sm text-muted">
            {billingMode === 'canje' && 'Paga con un bien o servicio: la mensualidad se registra como canje y no cuenta como ingreso en efectivo.'}
            {billingMode === 'exento' && 'No paga mensualidad. Cada mes se genera una boleta en $0 para el seguimiento.'}
            {billingMode === 'normal' && 'Paga su mensualidad cada mes.'}
          </p>
          {billingMode !== 'exento' && (
            <>
              <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
                <input type="checkbox" checked={hasOverride} onChange={(e) => setHasOverride(e.target.checked)} className="size-6 accent-[#C1121F]" />
                <span>
                  Tiene tarifa especial {plan && !hasOverride && <span className="font-normal text-muted">(el plan cuesta {formatMoney(plan.price_cents, plan.currency)})</span>}
                </span>
              </label>
              {hasOverride && (
                <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                  <TextInput label="Mensualidad especial" inputMode="decimal" value={overrideText} onChange={(e) => setOverrideText(e.target.value)} placeholder="975" hint="Ej.: corre 2 categorías" />
                  <div className="pb-7">
                    <Choice label="Moneda" value={overrideCurrency} onChange={setOverrideCurrency} options={[{ value: 'USD', label: '$' }, { value: 'CRC', label: '₡' }]} />
                  </div>
                </div>
              )}
            </>
          )}
          <TextInput label="Fecha de ingreso al programa" type="date" required value={startDate} onChange={(e) => onStartDate(e.target.value)} />
          <TextInput
            label="Día de cobro de cada mes"
            inputMode="numeric"
            value={billingDay}
            onChange={(e) => {
              setBillingDay(e.target.value.replace(/\D/g, ''))
              setBillingDayTouched(true)
            }}
            hint={`La mensualidad vence el día ${billingDay || '…'} de cada mes. Por defecto es el día en que ingresó (máximo 28).`}
          />
          {editing && (
            <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-6 accent-[#C1121F]" />
              <span>Piloto activo (si lo desmarca, ya no se le generan mensualidades)</span>
            </label>
          )}
        </Section>

        <Section title="Responsable del pago">
          <p className="-mt-2 text-sm text-muted">A esta persona le llegan los cobros, recordatorios y facturas. Puede tener varios pilotos (por ejemplo, hermanos).</p>
          {!editing && (
            <Choice
              label="¿Quién paga?"
              value={accountMode}
              onChange={setAccountMode}
              options={[
                { value: 'nuevo', label: 'Persona nueva' },
                { value: 'existente', label: 'Ya registrada' },
              ]}
            />
          )}
          {accountMode === 'existente' ? (
            <SelectInput label="Responsable" value={accountId} onChange={(e) => setAccountId(e.target.value)} hint={editing ? 'Para cambiar sus datos, use “Editar” en el perfil del piloto.' : undefined}>
              <option value="">Elegir…</option>
              {(accountsQ.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.phone ? ` · ${a.phone}` : ''}
                </option>
              ))}
            </SelectInput>
          ) : (
            <>
              <SelectInput label="Relación con el piloto" value={relationship} onChange={(e) => setRelationship(e.target.value)}>
                {RELATIONSHIPS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </SelectInput>
              {!sameAsPilot && <TextInput label="Nombre del responsable" value={accName} onChange={(e) => setAccName(e.target.value)} autoComplete="off" />}
              <TextInput label="WhatsApp para cobros" type="tel" inputMode="tel" value={accPhone} onChange={(e) => setAccPhone(e.target.value)} placeholder={sameAsPilot && pilotPhone ? pilotPhone : '8888 8888'} hint={sameAsPilot ? 'Si lo deja vacío se usa el del piloto.' : undefined} />
              <TextInput label="Correo (para facturas)" type="email" inputMode="email" value={accEmail} onChange={(e) => setAccEmail(e.target.value)} placeholder={sameAsPilot && pilotEmail ? pilotEmail : ''} />
            </>
          )}
        </Section>

        <Section title="Notas">
          <TextArea label="Notas internas (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Section>

        {error && (
          <p role="alert" className="rounded-xl bg-accent-soft p-3 text-[15px] font-semibold text-accent-dark">
            {error}
          </p>
        )}
        <Button type="submit" loading={save.isPending} block className="min-h-13 text-base">
          {editing ? 'Guardar cambios' : 'Agregar piloto'}
        </Button>
      </form>
    </>
  )
}
