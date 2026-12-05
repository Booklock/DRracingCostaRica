import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Account, BillingMode, ChargeOverview, Payment, PilotCategory, PilotOverview, PilotType } from '../../types/db'
import type { Currency } from '../../lib/money'

export function usePilots() {
  return useQuery({
    queryKey: ['pilots'],
    queryFn: async () => {
      const { data, error } = await supabase.from('pilots_overview').select('*').order('first_name').order('last_name')
      if (error) throw error
      return data as PilotOverview[]
    },
  })
}

export function usePilot(id: string | undefined) {
  return useQuery({
    queryKey: ['pilots', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('pilots_overview').select('*').eq('id', id!).single()
      if (error) throw error
      return data as PilotOverview
    },
  })
}

export function useAccounts() {
  return useQuery({
    queryKey: ['accounts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select('*').order('name')
      if (error) throw error
      return data as Account[]
    },
  })
}

export function useAccount(id: string | undefined) {
  return useQuery({
    queryKey: ['accounts', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select('*').eq('id', id!).single()
      if (error) throw error
      return data as Account
    },
  })
}

export function usePilotCharges(pilotId: string | undefined) {
  return useQuery({
    queryKey: ['charges', 'pilot', pilotId],
    enabled: !!pilotId,
    queryFn: async () => {
      const { data, error } = await supabase.from('charges_overview').select('*').eq('pilot_id', pilotId!).order('due_date', { ascending: false }).limit(60)
      if (error) throw error
      return data as ChargeOverview[]
    },
  })
}

export function usePilotPayments(pilotId: string | undefined) {
  return useQuery({
    queryKey: ['payments', 'pilot', pilotId],
    enabled: !!pilotId,
    queryFn: async () => {
      const { data, error } = await supabase.from('payments').select('*').eq('pilot_id', pilotId!).order('paid_on', { ascending: false }).limit(60)
      if (error) throw error
      return data as Payment[]
    },
  })
}

export interface AccountInput {
  name: string
  phone: string | null
  email: string | null
  relationship: string | null
}

export interface PilotInput {
  first_name: string
  last_name: string
  kart_number: string | null
  birthdate: string | null
  phone: string | null
  email: string | null
  pilot_type: PilotType
  plan_item_id: string | null
  monthly_override_cents: number | null
  monthly_override_currency: Currency
  billing_mode: BillingMode
  start_date: string
  billing_day: number
  active: boolean
  notes: string | null
}

export interface SavePilotArgs {
  id?: string
  pilot: PilotInput
  categories: PilotCategory[]
  /** Cuenta existente (id) o una nueva (datos). */
  account: { id: string } | { new: AccountInput }
}

/** Crea o actualiza un piloto (y su cuenta si es nueva). Devuelve el id del piloto. */
export function useSavePilot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, pilot, categories, account }: SavePilotArgs) => {
      let accountId: string
      if ('id' in account) {
        accountId = account.id
      } else {
        const { data, error } = await supabase.from('accounts').insert(account.new).select('id').single()
        if (error) throw error
        accountId = data.id
      }

      let pilotId = id
      if (pilotId) {
        const { error } = await supabase.from('pilots').update({ ...pilot, account_id: accountId }).eq('id', pilotId)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('pilots').insert({ ...pilot, account_id: accountId }).select('id').single()
        if (error) throw error
        pilotId = data.id as string
      }

      const del = await supabase.from('pilot_categories').delete().eq('pilot_id', pilotId)
      if (del.error) throw del.error
      if (categories.length) {
        const ins = await supabase.from('pilot_categories').insert(categories.map((category) => ({ pilot_id: pilotId, category })))
        if (ins.error) throw ins.error
      }

      // Si ya le toca la mensualidad de este mes, se crea de una vez.
      await supabase.rpc('generate_monthly_charges')
      return pilotId!
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pilots'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['charges'] })
    },
  })
}

export function useUpdateAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: Partial<Account> }) => {
      const { error } = await supabase.from('accounts').update(values).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['pilots'] })
      qc.invalidateQueries({ queryKey: ['charges'] })
    },
  })
}
