import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Diálogo modal sobre <dialog> nativo (showModal, top layer, Escape).
// API controlada: `abierto` decide si está abierto y `onCerrar` avisa
// de cualquier cierre (X, Escape, clic en backdrop o cierre programático
// del padre). El padre debe poner `abierto=false` en `onCerrar`.
// No hay tests DOM: la validación es visual y funcional en navegador.

interface DialogProps {
  abierto: boolean
  titulo: string
  onCerrar: () => void
  children: ReactNode
  className?: string
}

export function Dialog({ abierto, titulo, onCerrar, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const idTitulo = useId()
  const onCerrarRef = useRef(onCerrar)

  useEffect(() => {
    onCerrarRef.current = onCerrar
  })

  // Sincroniza el estado nativo con la prop; comprueba `open` para no
  // provocar InvalidStateError al abrir dos veces o cerrar algo cerrado.
  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    if (abierto && !dialogo.open) {
      dialogo.showModal()
      // Foco inicial en el primer campo del formulario, no en la X.
      dialogo.querySelector<HTMLElement>('form input, form select, form textarea')?.focus()
    } else if (!abierto && dialogo.open) {
      dialogo.close()
    }
  }, [abierto])

  // Bloquea el scroll del documento mientras está abierto y restaura el previo.
  useEffect(() => {
    if (!abierto) return
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previo
    }
  }, [abierto])

  // Si el componente se desmonta con el diálogo abierto, lo cierra.
  useEffect(() => {
    const dialogo = ref.current
    return () => {
      if (dialogo?.open) dialogo.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      aria-modal="true"
      onClose={() => onCerrarRef.current()}
      onClick={(e) => {
        // Con padding 0, un clic cuyo target es el <dialog> cae en el backdrop.
        if (e.target === ref.current) ref.current?.close()
      }}
      className={cn(
        'dialogo m-auto max-h-[calc(100dvh-2rem)] w-[min(42rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-border bg-card p-0 text-card-foreground shadow-2xl',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 id={idTitulo} className="text-base font-semibold">
          {titulo}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Cerrar"
          onClick={() => ref.current?.close()}
        >
          <X aria-hidden />
        </Button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  )
}
