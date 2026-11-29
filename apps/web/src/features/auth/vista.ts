// Decisión pura de qué vista pública o privada mostrar. Sin React ni dependencias:
// la precedencia es sin configurar > cargando > login > app.
export type VistaApp = 'sin-configurar' | 'cargando' | 'login' | 'app'

export interface EstadoVista {
  supabaseConfigurado: boolean
  cargando: boolean
  conSesion: boolean
}

export function decidirVista({ supabaseConfigurado, cargando, conSesion }: EstadoVista): VistaApp {
  if (!supabaseConfigurado) return 'sin-configurar'
  if (cargando) return 'cargando'
  return conSesion ? 'app' : 'login'
}
