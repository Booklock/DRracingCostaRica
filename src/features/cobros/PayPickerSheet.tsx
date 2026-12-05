import { useState } from 'react'
import { Search } from 'lucide-react'
import { Sheet } from '../../components/ui/Sheet'
import { EmptyState, LoadingBlock } from '../../components/ui/Card'
import { pilotName, type ChargeOverview } from '../../types/db'
import { useOutstanding } from './api'
import { ChargeRow } from './ChargeRow'
import { ChargeSheet } from './ChargeSheet'

/** "Registrar pago" desde Inicio: 1) elegir a quién, 2) llenar el pago. */
export function PayPickerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isLoading } = useOutstanding()
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<ChargeOverview | null>(null)
  if (!open) return null
  if (selected) return <ChargeSheet charge={selected} startWithPayment onClose={() => { setSelected(null); onClose() }} />

  const term = q.trim().toLowerCase()
  const list = (data ?? []).filter((c) => !term || `${pilotName(c)} ${c.account_name}`.toLowerCase().includes(term))
  return (
    <Sheet open onClose={onClose} title="¿Quién pagó?">
      <label className="mb-3 flex min-h-12 items-center gap-2 rounded-xl border border-[#D9D9D6] bg-white px-3">
        <Search size={18} className="text-muted" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar piloto o responsable" aria-label="Buscar" className="flex-1 bg-transparent text-base outline-none" />
      </label>
      {isLoading ? (
        <LoadingBlock />
      ) : !list.length ? (
        <EmptyState title="Nada pendiente">No hay cobros pendientes{term ? ' con ese nombre' : ''}.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white">
          {list.map((c) => (
            <ChargeRow key={c.id} c={c} onClick={() => setSelected(c)} />
          ))}
        </div>
      )}
    </Sheet>
  )
}
