import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, ChevronRight, FileText, LogOut, Settings as SettingsIcon, Tag, Users } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { PageHeader } from '../../components/layout/AppShell'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/Toast'
import { monthLabel, monthStart, todayCR } from '../../lib/dates'
import { errorMessage } from '../../lib/supabase'
import { useGenerateMonthly } from '../cobros/api'

const LINKS = [
  { to: '/mas/configuracion', label: 'Configuración', hint: 'Tipo de cambio, SINPE y datos del equipo', icon: SettingsIcon },
  { to: '/mas/precios', label: 'Planes y precios', hint: 'Mensualidades y servicios', icon: Tag },
  { to: '/mas/usuarios', label: 'Usuarios y accesos', hint: 'Invitar administradores y socios', icon: Users },
]

export function MasPage() {
  const { profile, signOut } = useAuth()
  const generate = useGenerateMonthly()
  const toast = useToast()
  const [done, setDone] = useState<number | null>(null)
  const month = monthStart(todayCR())

  async function runGenerate() {
    try {
      const n = await generate.mutateAsync(month)
      setDone(n)
      toast(n ? `Se crearon ${n} mensualidades` : 'Las mensualidades del mes ya estaban al día')
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  return (
    <>
      <PageHeader title="Más" subtitle={profile?.email} />
      <div className="flex flex-col gap-4 px-4 py-4">
        <ul className="overflow-hidden rounded-2xl bg-white">
          {LINKS.map(({ to, label, hint, icon: Icon }) => (
            <li key={to} className="border-b border-line last:border-0">
              <Link to={to} className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-black/5">
                <Icon size={22} className="text-accent" aria-hidden />
                <div className="flex-1">
                  <p className="font-semibold">{label}</p>
                  <p className="text-[13px] text-muted">{hint}</p>
                </div>
                <ChevronRight size={18} className="text-[#B0B0B0]" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>

        <section className="flex flex-col gap-3 rounded-2xl bg-white p-4">
          <div className="flex items-center gap-3">
            <CalendarClock size={22} className="text-accent" aria-hidden />
            <h2 className="font-display text-xl font-bold">Mensualidades</h2>
          </div>
          <p className="text-sm text-muted">
            Se generan solas todos los días a las 6 a.m. Si acaba de agregar o reactivar un piloto y no ve su cobro, toque este botón. No se duplican.
          </p>
          <Button variant="outline" onClick={runGenerate} loading={generate.isPending}>
            Generar mensualidades de {monthLabel(month)}
          </Button>
          {done != null && <p className="text-sm font-semibold text-ok">{done ? `Listo: ${done} nuevas.` : 'Todo estaba al día.'}</p>}
        </section>

        <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 text-sm text-muted">
          <div className="flex items-center gap-3 text-ink">
            <FileText size={22} className="text-accent" aria-hidden />
            <h2 className="font-display text-xl font-bold">Próximamente</h2>
          </div>
          <p>Etapa 2: cargos extra, cotizaciones y facturas · Etapa 3: calendario · Etapa 4: acceso para responsables y pilotos.</p>
        </section>

        <Button variant="outline" icon={<LogOut size={18} />} onClick={signOut}>
          Cerrar sesión
        </Button>
      </div>
    </>
  )
}
