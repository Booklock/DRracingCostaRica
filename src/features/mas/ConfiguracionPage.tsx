import { useEffect, useState, type FormEvent } from 'react'
import { PageHeader } from '../../components/layout/AppShell'
import { Button } from '../../components/ui/Button'
import { ErrorBlock, LoadingBlock } from '../../components/ui/Card'
import { TextInput } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { errorMessage } from '../../lib/supabase'
import { useSettings } from '../../lib/settings'
import { useUpdateSettings } from './api'

export function ConfiguracionPage() {
  const { data, isLoading, error } = useSettings()
  const update = useUpdateSettings()
  const toast = useToast()
  const [rate, setRate] = useState('')
  const [teamName, setTeamName] = useState('')
  const [teamPhone, setTeamPhone] = useState('')
  const [teamEmail, setTeamEmail] = useState('')
  const [sinpe, setSinpe] = useState('')
  const [sinpeName, setSinpeName] = useState('')
  const [bank, setBank] = useState('')
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (!data) return
    setRate(String(data.exchange_rate))
    setTeamName(data.team_name)
    setTeamPhone(data.team_phone ?? '')
    setTeamEmail(data.team_email ?? '')
    setSinpe(data.sinpe_number ?? '')
    setSinpeName(data.sinpe_name ?? '')
    setBank(data.bank_account ?? '')
  }, [data])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    const r = Number(rate.replace(',', '.'))
    if (!r || r < 100 || r > 2000) return setErr('El tipo de cambio debe ser un número, por ejemplo 450.')
    try {
      await update.mutateAsync({
        exchange_rate: r,
        team_name: teamName.trim() || 'DR Racing Costa Rica',
        team_phone: teamPhone.trim() || null,
        team_email: teamEmail.trim() || null,
        sinpe_number: sinpe.trim() || null,
        sinpe_name: sinpeName.trim() || null,
        bank_account: bank.trim() || null,
      })
      toast('Configuración guardada')
    } catch (e) {
      setErr(errorMessage(e))
    }
  }

  return (
    <>
      <PageHeader title="Configuración" back="/mas" />
      <div className="px-4 py-4">
        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock message={errorMessage(error)} />
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl bg-white p-4">
            <TextInput label="Tipo de cambio (₡ por $1)" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} error={err} hint="Se usa en los cobros nuevos. Los cobros anteriores conservan el tipo de cambio con que se crearon." />
            <h2 className="mt-2 font-display text-xl font-bold">Datos de pago (salen en los recordatorios)</h2>
            <TextInput label="Número de SINPE Móvil" type="tel" inputMode="tel" value={sinpe} onChange={(e) => setSinpe(e.target.value)} />
            <TextInput label="A nombre de" value={sinpeName} onChange={(e) => setSinpeName(e.target.value)} />
            <TextInput label="Cuenta bancaria / IBAN (opcional)" value={bank} onChange={(e) => setBank(e.target.value)} />
            <h2 className="mt-2 font-display text-xl font-bold">Equipo</h2>
            <TextInput label="Nombre del equipo" value={teamName} onChange={(e) => setTeamName(e.target.value)} />
            <TextInput label="Teléfono" type="tel" value={teamPhone} onChange={(e) => setTeamPhone(e.target.value)} />
            <TextInput label="Correo" type="email" value={teamEmail} onChange={(e) => setTeamEmail(e.target.value)} />
            <Button type="submit" loading={update.isPending} block>
              Guardar
            </Button>
          </form>
        )}
      </div>
    </>
  )
}
