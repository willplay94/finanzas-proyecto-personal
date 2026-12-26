import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Un solo cliente de Supabase para todo el frontend.
// database.types.ts ya se genera desde el proyecto alojado (nunca a mano),
// pero este cliente todavia no lo usa: conectarlo queda pendiente como
// cambio aparte.
const url: string = import.meta.env.VITE_SUPABASE_URL ?? ''
const anonKey: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

export const supabaseConfigurado: boolean = url.length > 0 && anonKey.length > 0

export const supabase: SupabaseClient | null = supabaseConfigurado
  ? createClient(url, anonKey)
  : null

export function requerirSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase no configurado: define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en apps/web/.env.local',
    )
  }
  return supabase
}
