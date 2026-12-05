import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import type { CatalogItem, Settings } from '../types/db'

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('settings').select('*').eq('id', 1).single()
      if (error) throw error
      return { ...data, exchange_rate: Number(data.exchange_rate) } as Settings
    },
    staleTime: 5 * 60_000,
  })
}

export function usePlans() {
  return useQuery({
    queryKey: ['catalog', 'plan'],
    queryFn: async () => {
      const { data, error } = await supabase.from('catalog_items').select('*').eq('kind', 'plan').order('sort_order')
      if (error) throw error
      return data as CatalogItem[]
    },
    staleTime: 5 * 60_000,
  })
}
