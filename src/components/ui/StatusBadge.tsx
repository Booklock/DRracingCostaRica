import type { DisplayStatus } from '../../types/db'

const LABEL: Record<DisplayStatus, string> = {
  por_revisar: 'Por revisar',
  pendiente: 'Pendiente',
  parcial: 'Abono parcial',
  pagado: 'Pagado',
  canje: 'Canje',
  exento: 'Exento',
  anulado: 'Anulado',
  atrasado: 'Atrasado',
}

const TONE: Record<DisplayStatus, string> = {
  por_revisar: 'bg-warn-soft text-warn',
  pendiente: 'bg-warn-soft text-warn',
  parcial: 'bg-warn-soft text-warn',
  pagado: 'bg-ok-soft text-ok',
  canje: 'bg-[#E8EEF9] text-[#24467A]',
  exento: 'bg-[#EDEDED] text-[#4A4A4A]',
  anulado: 'bg-[#EDEDED] text-[#4A4A4A] line-through',
  atrasado: 'bg-accent-soft text-accent-dark',
}

export function statusLabel(s: DisplayStatus) {
  return LABEL[s]
}

export function StatusBadge({ status }: { status: DisplayStatus }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${TONE[status]}`}>{LABEL[status]}</span>
}
