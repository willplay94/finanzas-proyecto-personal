import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { ConfirmDialog } from '@/components/ui/confirmacion'
import { Dialog } from '@/components/ui/dialog'
import {
  ContextoModalFormulario,
  type ContextoModal,
} from '@/components/ui/use-modal-formulario'

// Modal de formulario «nuevo/editar» del sistema de diseño.
//
//  - <DialogFormulario abierto titulo onCerrar>: Dialog con cierre estricto (ni Escape
//    ni el fondo cierran), X bloqueada mientras se guarda y, si el usuario tocó algún
//    campo, «¿Descartar los cambios?» antes de cerrar con Cancelar o la X.
//  - useModalFormulario(guardando) dentro del formulario: publica «guardando» al modal
//    y devuelve { cancelar, alCambiar, marcarSucio }:
//        const { cancelar, alCambiar } = useModalFormulario(guardando)
//        <form onChange={alCambiar} …>  …  <Button onClick={cancelar}>Cancelar</Button>
//    `alCambiar` marca el formulario como modificado con cualquier cambio de campo;
//    `marcarSucio()` es para cambios por código (botones que rellenan o añaden filas).
//    Tras guardar con éxito el padre pone `abierto=false` y no se pregunta nada.
//  - Orden de botones del formulario: «Cancelar» (secondary) y luego «Guardar» (primario).
// «Sucio» = el usuario modificó algún campo (aunque luego lo devuelva a su valor).

interface Props {
  abierto: boolean
  titulo: string
  /** El padre debe poner `abierto=false` aquí. */
  onCerrar: () => void
  children: ReactNode
  className?: string
}

export function DialogFormulario({ abierto, titulo, onCerrar, children, className }: Props) {
  const [guardando, setGuardando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const sucioRef = useRef(false)
  const guardandoRef = useRef(false)
  const onCerrarRef = useRef(onCerrar)
  useEffect(() => {
    onCerrarRef.current = onCerrar
  })

  const cancelar = useCallback(() => {
    if (guardandoRef.current) return
    if (sucioRef.current) setConfirmando(true)
    else onCerrarRef.current()
  }, [])

  const publicar = useCallback((g: boolean, s: boolean) => {
    guardandoRef.current = g
    sucioRef.current = s
    setGuardando(g)
  }, [])

  const contexto = useMemo<ContextoModal>(() => ({ publicar, cancelar }), [publicar, cancelar])

  return (
    <>
      <Dialog
        abierto={abierto}
        titulo={titulo}
        cierreEstricto
        bloqueado={guardando}
        onIntentarCerrar={cancelar}
        onCerrar={() => {
          setConfirmando(false)
          onCerrar()
        }}
        className={className}
      >
        <ContextoModalFormulario.Provider value={contexto}>
          {children}
        </ContextoModalFormulario.Provider>
      </Dialog>
      <ConfirmDialog
        abierto={abierto && confirmando}
        titulo="¿Descartar los cambios?"
        descripcion="Los datos que escribiste no se guardarán."
        textoConfirmar="Descartar"
        textoCancelar="Seguir editando"
        destructivo
        onCancelar={() => setConfirmando(false)}
        onConfirmar={() => {
          setConfirmando(false)
          onCerrar()
        }}
      />
    </>
  )
}
