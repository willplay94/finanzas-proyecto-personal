import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Un solo cliente de Supabase para todo el frontend.
// Pendiente Fase 0/3: tiparlo con database.types.ts GENERADO desde el
// proyecto alojado (nunca a mano). Eso requiere autorizacion especifica
// para operar contra el Supabase real, aun no otorgada.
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
