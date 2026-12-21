import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { tipografia } from '@/components/ui/tipografia'
import { cn } from '@/lib/utils'

// Diálogo modal sobre <dialog> nativo (showModal, top layer, Escape).
// API controlada: `abierto` decide si está abierto y `onCerrar` avisa
// de cualquier cierre (X, Escape, clic en backdrop o cierre programático
// del padre). El padre debe poner `abierto=false` en `onCerrar`.
// `cierreEstricto` (formularios): ni Escape ni el clic en el fondo cierran;
// solo la X, el padre (Cancelar / Guardar con éxito) o `abierto=false`.
// `onIntentarCerrar`: si se pasa, la X (y Escape/fondo si no es estricto) NO cierran:
// avisan al padre para que decida (p. ej. preguntar «¿Descartar los cambios?»); el
// padre cierra poniendo `abierto=false`. Ver `dialog-formulario.tsx`.
// Foco inicial: el elemento con `data-autofoco` o, si no, el primer campo de un form.
// No hay tests DOM: la validación es visual y funcional en navegador.

let dialogosAbiertos = 0
let overflowOriginal = ''

function bloquearScroll() {
  if (dialogosAbiertos === 0) overflowOriginal = document.body.style.overflow
  dialogosAbiertos += 1
  document.body.style.overflow = 'hidden'
}

function desbloquearScroll() {
  dialogosAbiertos = Math.max(0, dialogosAbiertos - 1)
  if (dialogosAbiertos === 0) document.body.style.overflow = overflowOriginal
}

interface DialogProps {
  abierto: boolean
  titulo: string
  onCerrar: () => void
  children: ReactNode
  className?: string
  /** No se cierra con Escape ni con clic en el fondo. Por defecto, false. */
  cierreEstricto?: boolean
  /** Deshabilita la X (p. ej. mientras se guarda). Por defecto, false. */
  bloqueado?: boolean
  /** Intercepta los intentos de cierre del usuario (X, y Escape/fondo si no es estricto). */
  onIntentarCerrar?: () => void
}

export function Dialog({
  abierto,
  titulo,
  onCerrar,
  children,
  className,
  cierreEstricto = false,
  bloqueado = false,
  onIntentarCerrar,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const idTitulo = useId()
  const onCerrarRef = useRef(onCerrar)
  const abiertoRef = useRef(abierto)
  const estrictoRef = useRef(cierreEstricto)
  const intentarRef = useRef(onIntentarCerrar)
  // true cuando el cierre lo pide el código (X, padre), no el navegador.
  const cierreIntencionadoRef = useRef(false)

  useEffect(() => {
    onCerrarRef.current = onCerrar
    abiertoRef.current = abierto
    estrictoRef.current = cierreEstricto
    intentarRef.current = onIntentarCerrar
  })

  // Cierre pedido por el usuario: si el padre intercepta, le avisa; si no, cierra.
  function pedirCierre() {
    if (intentarRef.current) intentarRef.current()
    else cerrarIntencionadamente()
  }

  function cerrarIntencionadamente() {
    const dialogo = ref.current
    if (!dialogo?.open) return
    cierreIntencionadoRef.current = true
    dialogo.close()
  }

  // Sincroniza el estado nativo con la prop; comprueba `open` para no
  // provocar InvalidStateError al abrir dos veces o cerrar algo cerrado.
  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    if (abierto && !dialogo.open) {
      dialogo.showModal()
      // Foco inicial en el elemento marcado o en el primer campo del formulario, no en la X.
      dialogo
        .querySelector<HTMLElement>(
          '[data-autofoco], form input, form select, form textarea',
        )
        ?.focus()
    } else if (!abierto && dialogo.open) {
      cierreIntencionadoRef.current = true
      dialogo.close()
    }
  }, [abierto])

  // Bloquea el scroll del documento mientras haya algún diálogo abierto. Con un
  // contador compartido: si dos diálogos se cierran en el mismo commit (formulario
  // + confirmación de descartar), el `overflow` original se restaura una sola vez,
  // cuando se cierra el último, y nunca queda el valor «hidden» de uno intermedio.
  useEffect(() => {
    if (!abierto) return
    bloquearScroll()
    return desbloquearScroll
  }, [abierto])

  // Si el componente se desmonta con el diálogo abierto, lo cierra.
  useEffect(() => {
    const dialogo = ref.current
    return () => {
      if (dialogo?.open) {
        cierreIntencionadoRef.current = true
        dialogo.close()
      }
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      aria-modal="true"
      onCancel={(e) => {
        // Escape: en modo estricto no cierra; con interceptor, lo consulta.
        if (cierreEstricto || onIntentarCerrar) e.preventDefault()
        if (!cierreEstricto && onIntentarCerrar) onIntentarCerrar()
      }}
      onClose={() => {
        const intencionado = cierreIntencionadoRef.current
        cierreIntencionadoRef.current = false
        // Chrome ignora el segundo preventDefault de Escape seguido sin
        // interacción y cierra igualmente: en modo estricto (o con interceptor)
        // se reabre, y con interceptor se consulta al padre.
        if (
          (estrictoRef.current || intentarRef.current) &&
          !intencionado &&
          abiertoRef.current
        ) {
          ref.current?.showModal()
          if (!estrictoRef.current) intentarRef.current?.()
          return
        }
        onCerrarRef.current()
      }}
      onClick={(e) => {
        // Con padding 0, un clic cuyo target es el <dialog> cae en el backdrop.
        if (e.target === ref.current && !cierreEstricto) pedirCierre()
      }}
      className={cn(
        'dialogo m-auto max-h-[calc(100dvh-2rem)] w-[min(42rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-border bg-card p-0 text-card-foreground shadow-2xl',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 id={idTitulo} className={tipografia.grupo}>
          {titulo}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Cerrar"
          disabled={bloqueado}
          onClick={pedirCierre}
        >
          <X aria-hidden />
        </Button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  )
}
