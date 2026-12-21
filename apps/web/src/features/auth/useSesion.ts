import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'

import { supabase } from '@/lib/supabase'

// Sesion solo con el SDK de Supabase (getSession + onAuthStateChange),
// como en el legacy. Sin tokens guardados por cuenta propia.
export function useSesion(): { sesion: Session | null; cargando: boolean } {
  const [sesion, setSesion] = useState<Session | null>(null)
  // Sin cliente configurado no hay nada que esperar: se inicia ya sin carga.
  const [cargando, setCargando] = useState(supabase !== null)

  useEffect(() => {
    if (!supabase) return
    let activa = true
    void supabase.auth.getSession().then(({ data }) => {
      if (!activa) return
      setSesion(data.session)
      setCargando(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_evento, nueva) => {
      setSesion(nueva)
      setCargando(false)
    })
    return () => {
      activa = false
      listener.subscription.unsubscribe()
    }
  }, [])

  return { sesion, cargando }
}
