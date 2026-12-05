import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { CatalogItem, Invitation, Profile, Settings, UserRole } from '../../types/db'

export function useUpdateSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (values: Partial<Settings>) => {
      const { error } = await supabase.from('settings').update(values).eq('id', 1)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  })
}

export function useCatalog() {
  return useQuery({
    queryKey: ['catalog', 'all'],
    queryFn: async () => {
      const { data, error } = await supabase.from('catalog_items').select('*').order('sort_order')
      if (error) throw error
      return data as CatalogItem[]
    },
  })
}

export function useUpdateCatalogItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: Partial<CatalogItem> }) => {
      const { error } = await supabase.from('catalog_items').update(values).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['catalog'] })
      qc.invalidateQueries({ queryKey: ['pilots'] })
    },
  })
}

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const [profiles, invitations] = await Promise.all([
        supabase.from('profiles').select('*').not('role', 'is', null).order('created_at'),
        supabase.from('invitations').select('*').is('accepted_at', null).order('created_at', { ascending: false }),
      ])
      if (profiles.error) throw profiles.error
      if (invitations.error) throw invitations.error
      return { profiles: profiles.data as Profile[], invitations: invitations.data as Invitation[] }
    },
  })
}

export function useInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { email: string; full_name: string | null; role: UserRole; can_see_sales: boolean }) => {
      const { data: me } = await supabase.auth.getUser()
      const { error } = await supabase.from('invitations').insert({ ...v, email: v.email.trim().toLowerCase(), invited_by: me.user?.id })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
}

export function useDeleteInvitation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('invitations').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
}

export function useRemoveAccess() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('profiles').update({ role: null, can_see_sales: false }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
}
