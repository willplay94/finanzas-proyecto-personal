import { createContext, useContext } from 'react'

// Contexto y hook de los avisos flotantes (ver aviso.tsx).
// Separados del componente para que el fast refresh funcione.

export type VarianteAviso = 'error' | 'exito' | 'info'

export interface OpcionesAviso {
  /**
   * El aviso no se cierra solo, no lo borra `limpiar()` y solo se va con su botón de
   * cerrar. Para lo que el usuario debe leer sí o sí (otra compra, fijos repetidos,
   * errores de un mes creado a medias).
   */
  persistente?: boolean
}

export interface ApiAviso {
  exito: (mensaje: string, opciones?: OpcionesAviso) => void
  error: (mensaje: string, opciones?: OpcionesAviso) => void
  info: (mensaje: string, opciones?: OpcionesAviso) => void
  /** Cierra los avisos visibles no persistentes (p. ej. al empezar una acción nueva). */
  limpiar: () => void
  /** Retira el aviso con ese mensaje exacto, aunque sea persistente (p. ej. al resolverse lo que anunciaba). */
  retirar: (mensaje: string) => void
}

export const ContextoAviso = createContext<ApiAviso | null>(null)

/** Devuelve la API de avisos flotantes. Requiere <AvisosProvider> en la raíz. */
export function useAviso(): ApiAviso {
  const api = useContext(ContextoAviso)
  if (api === null) throw new Error('useAviso requiere <AvisosProvider> en la raíz de la app.')
  return api
}
