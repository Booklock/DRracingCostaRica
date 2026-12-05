import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { addMonths } from '../../lib/dates'
import type { Currency } from '../../lib/money'
import type { ChargeOverview, PaymentMethod } from '../../types/db'

/** Cargos que vencen dentro del mes indicado ('YYYY-MM-01'). */
export function useMonthCharges(month: string) {
  return useQuery({
    queryKey: ['charges', 'month', month],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('charges_overview')
        .select('*')
        .gte('due_date', month)
        .lt('due_date', addMonths(month, 1))
        .neq('status', 'anulado')
        .order('due_date')
      if (error) throw error
      return data as ChargeOverview[]
    },
  })
}

/** Todo lo que falta cobrar (de cualquier mes), lo más viejo primero. */
export function useOutstanding() {
  return useQuery({
    queryKey: ['charges', 'outstanding'],
    queryFn: async () => {
      const { data, error } = await supabase.from('charges_overview').select('*').in('status', ['pendiente', 'parcial']).order('due_date')
      if (error) throw error
      return data as ChargeOverview[]
    },
  })
}

export interface PaymentInput {
  charge: ChargeOverview
  amount_cents: number
  currency: Currency
  exchange_rate: number
  method: PaymentMethod
  paid_on: string
  reference: string | null
  notes: string | null
  receipt: File | null
}

export function useRegisterPayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: PaymentInput) => {
      let receiptPath: string | null = null
      if (p.receipt) {
        const ext = (p.receipt.name.split('.').pop() || 'jpg').toLowerCase()
        receiptPath = `${p.charge.account_id}/${crypto.randomUUID()}.${ext}`
        const up = await supabase.storage.from('receipts').upload(receiptPath, p.receipt, { contentType: p.receipt.type || undefined })
        if (up.error) throw up.error
      }
      const { data, error } = await supabase.rpc('register_payment', {
        p_charge_id: p.charge.id,
        p_amount_cents: p.amount_cents,
        p_currency: p.currency,
        p_method: p.method,
        p_exchange_rate: p.exchange_rate,
        p_paid_on: p.paid_on,
        p_reference: p.reference,
        p_receipt_path: receiptPath,
        p_notes: p.notes,
      })
      if (error) {
        if (receiptPath) await supabase.storage.from('receipts').remove([receiptPath])
        throw error
      }
      return data as string
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['charges'] })
      qc.invalidateQueries({ queryKey: ['payments'] })
      qc.invalidateQueries({ queryKey: ['pilots'] })
    },
  })
}

export function useDeletePayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, receipt_path }: { id: string; receipt_path: string | null }) => {
      const { error } = await supabase.from('payments').delete().eq('id', id)
      if (error) throw error
      if (receipt_path) await supabase.storage.from('receipts').remove([receipt_path])
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['charges'] })
      qc.invalidateQueries({ queryKey: ['payments'] })
      qc.invalidateQueries({ queryKey: ['pilots'] })
    },
  })
}

export function useSetChargeStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'anulado' | 'pendiente' }) => {
      const { error } = await supabase.from('charges').update({ status }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['charges'] })
      qc.invalidateQueries({ queryKey: ['pilots'] })
    },
  })
}

export function useGenerateMonthly() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (month?: string) => {
      const { data, error } = await supabase.rpc('generate_monthly_charges', month ? { p_period: month } : {})
      if (error) throw error
      return data as number
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['charges'] })
      qc.invalidateQueries({ queryKey: ['pilots'] })
    },
  })
}

export async function receiptUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('receipts').createSignedUrl(path, 60 * 10)
  return data?.signedUrl ?? null
}
