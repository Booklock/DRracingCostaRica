import { useState } from 'react'
import { PageHeader } from '../../components/layout/AppShell'
import { Button } from '../../components/ui/Button'
import { ErrorBlock, LoadingBlock } from '../../components/ui/Card'
import { useToast } from '../../components/ui/Toast'
import { centsToInput, CURRENCY_SYMBOL, formatMoney, parseMoney } from '../../lib/money'
import { errorMessage } from '../../lib/supabase'
import type { CatalogItem } from '../../types/db'
import { useCatalog, useUpdateCatalogItem } from './api'

export function PreciosPage() {
  const { data, isLoading, error } = useCatalog()
  return (
    <>
      <PageHeader title="Planes y precios" back="/mas" />
      <div className="flex flex-col gap-3 px-4 py-4">
        <p className="text-sm text-muted">Un cambio de precio aplica a las mensualidades que se generen de ahora en adelante. Los pilotos con tarifa especial no cambian.</p>
        {isLoading ? <LoadingBlock /> : error ? <ErrorBlock message={errorMessage(error)} /> : data?.map((item) => <PriceRow key={item.id} item={item} />)}
      </div>
    </>
  )
}

function PriceRow({ item }: { item: CatalogItem }) {
  const [text, setText] = useState(centsToInput(item.price_cents))
  const update = useUpdateCatalogItem()
  const toast = useToast()
  const cents = parseMoney(text)
  const changed = cents != null && cents !== item.price_cents

  async function save() {
    if (cents == null) return
    try {
      await update.mutateAsync({ id: item.id, values: { price_cents: cents } })
      toast(`${item.name}: ${formatMoney(cents, item.currency)}`)
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-white p-4">
      <div>
        <p className="font-semibold">{item.name}</p>
        <p className="text-[13px] text-muted">
          {item.kind === 'plan' ? 'Mensualidad' : `Por ${item.unit}`}
          {item.description && ` · ${item.description}`}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <label className="flex min-h-12 flex-1 items-center gap-1 rounded-xl border border-[#D9D9D6] px-3">
          <span className="text-muted">{CURRENCY_SYMBOL[item.currency]}</span>
          <input value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" aria-label={`Precio de ${item.name}`} className="flex-1 bg-transparent text-lg font-bold outline-none" />
        </label>
        <Button onClick={save} disabled={!changed} loading={update.isPending}>
          Guardar
        </Button>
      </div>
    </div>
  )
}
