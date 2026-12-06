import { createClient } from '@supabase/supabase-js'

/** Deja solo "https://proyecto.supabase.co" aunque se haya pegado con "/rest/v1/" u otra ruta. */
function cleanUrl(raw: string | undefined): string | undefined {
  const v = raw?.trim()
  if (!v) return undefined
  try {
    return new URL(v).origin
  } catch {
    return undefined
  }
}

const url = cleanUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined)
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

export const supabaseConfigured = Boolean(url && anonKey)

export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
})

/** Convierte un error de Supabase en un mensaje entendible en español. */
export function errorMessage(err: unknown): string {
  if (!err) return 'Ocurrió un error inesperado.'
  const msg = typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : String(err)
  if (/row-level security|permission denied|42501/i.test(msg)) return 'No tiene permiso para hacer esto.'
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Sin conexión. Revise el internet e intentá de nuevo.'
  if (/rate limit/i.test(msg)) return 'Demasiados intentos. Espere un minuto e intentá de nuevo.'
  return msg
}
