import { useEffect, useState, type FormEvent } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { Button } from '../../components/ui/Button'
import { SelectInput, TextArea, TextInput } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { errorMessage } from '../../lib/supabase'
import type { Account } from '../../types/db'
import { useUpdateAccount } from './api'

/** Editar los datos del responsable del pago (contacto y datos de facturación). */
export function AccountSheet({ account, open, onClose }: { account: Account | undefined; open: boolean; onClose: () => void }) {
  const update = useUpdateAccount()
  const toast = useToast()
  const [v, setV] = useState<Partial<Account>>({})
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (account && open) setV(account)
  }, [account, open])

  if (!account) return null
  const f = (k: keyof Account) => ({
    value: (v[k] as string | null | undefined) ?? '',
    onChange: (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value || null })),
  })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!v.name?.trim()) return setError('El nombre es obligatorio.')
    try {
      await update.mutateAsync({
        id: account!.id,
        values: {
          name: v.name.trim(),
          phone: v.phone ?? null,
          email: v.email ?? null,
          relationship: v.relationship ?? null,
          billing_name: v.billing_name ?? null,
          billing_id_type: v.billing_id_type ?? null,
          billing_id: v.billing_id ?? null,
          billing_email: v.billing_email ?? null,
          notes: v.notes ?? null,
        },
      })
      toast('Responsable actualizado')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Responsable del pago">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextInput label="Nombre" required {...f('name')} />
        <TextInput label="WhatsApp" type="tel" inputMode="tel" {...f('phone')} />
        <TextInput label="Correo" type="email" inputMode="email" {...f('email')} />
        <TextInput label="Relación con el/los piloto(s)" {...f('relationship')} />
        <h3 className="mt-2 font-display text-lg font-bold">Datos para factura (opcional)</h3>
        <TextInput label="Nombre o razón social" {...f('billing_name')} />
        <SelectInput label="Tipo de identificación" {...f('billing_id_type')}>
          <option value="">—</option>
          <option value="fisica">Cédula física</option>
          <option value="juridica">Cédula jurídica</option>
          <option value="dimex">DIMEX</option>
          <option value="nite">NITE</option>
          <option value="extranjero">Extranjero</option>
        </SelectInput>
        <TextInput label="Número de identificación" {...f('billing_id')} />
        <TextInput label="Correo para facturas" type="email" {...f('billing_email')} />
        <TextArea label="Notas" {...f('notes')} />
        {error && <p role="alert" className="text-sm font-semibold text-accent-dark">{error}</p>}
        <Button type="submit" loading={update.isPending} block>
          Guardar
        </Button>
      </form>
    </Sheet>
  )
}
