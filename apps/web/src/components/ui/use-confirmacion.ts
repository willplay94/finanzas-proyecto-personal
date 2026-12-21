import { createContext, useContext, type ReactNode } from 'react'

// Contexto y hook de las confirmaciones imperativas (ver confirmacion.tsx).
// Separados del componente para que el fast refresh funcione.

export interface OpcionesConfirmacion {
  titulo: string
  descripcion?: ReactNode
  textoConfirmar?: string
  textoCancelar?: string
  destructivo?: boolean
}

export type Confirmar = (opciones: OpcionesConfirmacion) => Promise<boolean>

export const ContextoConfirmacion = createContext<Confirmar | null>(null)

/** Devuelve `confirmar(opciones): Promise<boolean>`. Requiere <ConfirmacionProvider>. */
export function useConfirmacion(): Confirmar {
  const confirmar = useContext(ContextoConfirmacion)
  if (confirmar === null) {
    throw new Error('useConfirmacion requiere <ConfirmacionProvider> en la raíz de la app.')
  }
  return confirmar
}

// Permite cancelar (resolver a false) cualquier confirmación abierta, p. ej. al
// cerrar sesión o cambiar de usuario.
export const ContextoCancelarConfirmacion = createContext<(() => void) | null>(null)

export function useCancelarConfirmaciones(): () => void {
  const cancelar = useContext(ContextoCancelarConfirmacion)
  if (cancelar === null) {
    throw new Error('useCancelarConfirmaciones requiere <ConfirmacionProvider> en la raíz de la app.')
  }
  return cancelar
}
