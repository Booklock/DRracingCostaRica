import { useState, type FormEvent } from 'react'
import { Trash2, UserPlus } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { PageHeader } from '../../components/layout/AppShell'
import { Button } from '../../components/ui/Button'
import { ErrorBlock, LoadingBlock } from '../../components/ui/Card'
import { Choice, TextInput } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { errorMessage } from '../../lib/supabase'
import type { UserRole } from '../../types/db'
import { useDeleteInvitation, useInvite, useRemoveAccess, useUsers } from './api'

const ROLE_LABEL: Record<UserRole, string> = { admin: 'Administración', socio: 'Socio', mecanico: 'Mecánico', cliente: 'Responsable / piloto' }

export function UsuariosPage() {
  const { profile: me } = useAuth()
  const { data, isLoading, error } = useUsers()
  const invite = useInvite()
  const delInv = useDeleteInvitation()
  const removeAccess = useRemoveAccess()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<UserRole>('admin')
  const [sales, setSales] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErr('Escriba un correo válido.')
    try {
      await invite.mutateAsync({ email, full_name: name.trim() || null, role, can_see_sales: role === 'socio' && sales })
      toast('Invitación creada')
      setEmail('')
      setName('')
      setSales(false)
    } catch (e) {
      setErr(errorMessage(e))
    }
  }

  async function revoke(id: string, label: string) {
    if (!confirm(`¿Quitarle el acceso a ${label}?`)) return
    try {
      await removeAccess.mutateAsync(id)
      toast('Acceso retirado')
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  return (
    <>
      <PageHeader title="Usuarios y accesos" back="/mas" />
      <div className="flex flex-col gap-4 px-4 py-4">
        <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl bg-white p-4">
          <h2 className="font-display text-xl font-bold">Invitar a alguien</h2>
          <p className="-mt-2 text-sm text-muted">La persona entra a la app con este correo y recibe el acceso automáticamente. Envíele el enlace de la app por WhatsApp.</p>
          <TextInput label="Correo" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={err} />
          <TextInput label="Nombre" value={name} onChange={(e) => setName(e.target.value)} />
          <Choice
            label="Rol"
            value={role}
            onChange={setRole}
            options={[
              { value: 'admin', label: 'Administración' },
              { value: 'socio', label: 'Socio' },
              { value: 'mecanico', label: 'Mecánico' },
            ]}
          />
          {role === 'socio' && (
            <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
              <input type="checkbox" checked={sales} onChange={(e) => setSales(e.target.checked)} className="size-6 accent-[#C1121F]" />
              Puede ver oportunidades de venta de karts
            </label>
          )}
          <Button type="submit" icon={<UserPlus size={18} />} loading={invite.isPending}>
            Crear invitación
          </Button>
        </form>

        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock message={errorMessage(error)} />
        ) : (
          <>
            {!!data?.invitations.length && (
              <section className="flex flex-col gap-2">
                <h2 className="font-display text-xl font-bold">Invitaciones pendientes</h2>
                <ul className="overflow-hidden rounded-2xl bg-white">
                  {data.invitations.map((i) => (
                    <li key={i.id} className="flex items-center gap-2 border-b border-line px-4 py-3 last:border-0">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{i.full_name ?? i.email}</p>
                        <p className="truncate text-[13px] text-muted">{i.email} · {ROLE_LABEL[i.role]}</p>
                      </div>
                      <button onClick={() => delInv.mutate(i.id)} className="flex size-11 items-center justify-center rounded-full text-accent hover:bg-accent-soft" aria-label={`Borrar invitación de ${i.email}`}>
                        <Trash2 size={20} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="flex flex-col gap-2">
              <h2 className="font-display text-xl font-bold">Con acceso</h2>
              <ul className="overflow-hidden rounded-2xl bg-white">
                {data?.profiles.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 border-b border-line px-4 py-3 last:border-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.full_name ?? p.email} {p.id === me?.id && <span className="text-muted">(usted)</span>}</p>
                      <p className="truncate text-[13px] text-muted">{p.email} · {p.role && ROLE_LABEL[p.role]}{p.can_see_sales && ' · ve ventas'}</p>
                    </div>
                    {p.id !== me?.id && (
                      <button onClick={() => revoke(p.id, p.full_name ?? p.email)} className="flex size-11 items-center justify-center rounded-full text-accent hover:bg-accent-soft" aria-label={`Quitar acceso a ${p.email}`}>
                        <Trash2 size={20} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </>
  )
}
