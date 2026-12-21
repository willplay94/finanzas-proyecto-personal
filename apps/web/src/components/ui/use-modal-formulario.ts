import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ChangeEventHandler,
} from 'react'

// Contexto y hook de los formularios en modal (ver dialog-formulario.tsx).
// Separados del componente para que el fast refresh funcione.

export interface ContextoModal {
  publicar: (guardando: boolean, sucio: boolean) => void
  cancelar: () => void
}

export const ContextoModalFormulario = createContext<ContextoModal | null>(null)

/**
 * Para formularios dentro de <DialogFormulario>. Publica `guardando` (bloquea la X) y
 * lleva la cuenta de si el usuario modificó algo. Fuera de un modal, `cancelar` no hace nada.
 */
export function useModalFormulario(guardando: boolean) {
  const contexto = useContext(ContextoModalFormulario)
  const [sucio, setSucio] = useState(false)

  useEffect(() => {
    contexto?.publicar(guardando, sucio)
  }, [contexto, guardando, sucio])
  // Al desmontarse (cierre del modal) libera el estado para el siguiente formulario.
  useEffect(() => () => contexto?.publicar(false, false), [contexto])

  const marcarSucio = useCallback(() => setSucio(true), [])
  const alCambiar = useCallback<ChangeEventHandler>(() => setSucio(true), [])
  const cancelar = useCallback(() => contexto?.cancelar(), [contexto])

  return { cancelar, alCambiar, marcarSucio, sucio }
}
