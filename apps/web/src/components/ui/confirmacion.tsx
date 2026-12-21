import {
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import {
  ContextoCancelarConfirmacion,
  ContextoConfirmacion,
  type Confirmar,
  type OpcionesConfirmacion,
} from '@/components/ui/use-confirmacion'

// Confirmaciones propias (sustituyen a window.confirm), sobre Dialog.
//
//  - Declarativo: <ConfirmDialog abierto titulo descripcion onConfirmar onCancelar … />.
//    Admite `children` (p. ej. un select de reasignación), `enCurso` y `error`.
//  - Imperativo: con <ConfirmacionProvider> montado en la raíz (App.tsx),
//      const confirmar = useConfirmacion()
//      if (!(await confirmar({ titulo: '¿Eliminar este gasto?', destructivo: true }))) return
//    devuelve true al confirmar y false al cancelar, Escape o clic en el fondo.
// Textos en español, preguntas con «¿…?». Sin tests DOM: validación en navegador.

interface ConfirmDialogProps {
  abierto: boolean
  titulo: string
  descripcion?: ReactNode
  /** Contenido extra entre la descripción y los botones (formulario corto, select…). */
  children?: ReactNode
  textoConfirmar?: string
  textoCancelar?: string
  /** Texto del botón de confirmar mientras `enCurso`. Por defecto «Procesando…». */
  textoEnCurso?: string
  /** Botón de confirmar en rojo (eliminar, desactivar, descartar). */
  destructivo?: boolean
  /** Acción asíncrona en marcha: bloquea botones, X y cierre. */
  enCurso?: boolean
  /** Error de la acción, mostrado dentro del diálogo. */
  error?: string | null
  /**
   * Segunda opción opcional entre Cancelar y la confirmación principal (p. ej.
   * «Solo esta cuota» frente a «Esta y las siguientes»). Se bloquea con `enCurso`.
   */
  accionSecundaria?: { texto: string; onClick: () => void; destructiva?: boolean }
  onConfirmar: () => void
  onCancelar: () => void
}

export function ConfirmDialog({
  abierto,
  titulo,
  descripcion,
  children,
  textoConfirmar = 'Confirmar',
  textoCancelar = 'Cancelar',
  textoEnCurso = 'Procesando…',
  destructivo = false,
  enCurso = false,
  error = null,
  accionSecundaria,
  onConfirmar,
  onCancelar,
}: ConfirmDialogProps) {
  return (
    <Dialog
      abierto={abierto}
      titulo={titulo}
      cierreEstricto={enCurso}
      bloqueado={enCurso}
      onCerrar={onCancelar}
      className="w-[min(28rem,calc(100vw-2rem))]"
    >
      {abierto && (
        <div className="flex flex-col gap-4">
          {descripcion != null && (
            <div className="text-sm text-muted-foreground">{descripcion}</div>
          )}
          {children}
          {error != null && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {/* Foco inicial en Cancelar: la acción segura. */}
            <Button
              type="button"
              variant="secondary"
              data-autofoco
              disabled={enCurso}
              onClick={onCancelar}
            >
              {textoCancelar}
            </Button>
            {accionSecundaria && (
              <Button
                type="button"
                variant={accionSecundaria.destructiva ? 'destructive' : 'outline'}
                disabled={enCurso}
                onClick={accionSecundaria.onClick}
              >
                {accionSecundaria.texto}
              </Button>
            )}
            <Button
              type="button"
              variant={destructivo ? 'destructive' : 'default'}
              disabled={enCurso}
              onClick={onConfirmar}
            >
              {enCurso ? textoEnCurso : textoConfirmar}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}

interface Pendiente {
  opciones: OpcionesConfirmacion
  resolver: (valor: boolean) => void
}

export function ConfirmacionProvider({ children }: { children: ReactNode }) {
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const pendienteRef = useRef<Pendiente | null>(null)

  const confirmar = useCallback<Confirmar>((opciones) => {
    // Una confirmación nueva cancela la anterior que siguiera abierta.
    pendienteRef.current?.resolver(false)
    return new Promise<boolean>((resolver) => {
      const nueva = { opciones, resolver }
      pendienteRef.current = nueva
      setPendiente(nueva)
    })
  }, [])

  const resolver = useCallback((valor: boolean) => {
    pendienteRef.current?.resolver(valor)
    pendienteRef.current = null
    setPendiente(null)
  }, [])

  const cancelarTodas = useCallback(() => resolver(false), [resolver])

  const opciones = pendiente?.opciones

  return (
    <ContextoConfirmacion.Provider value={confirmar}>
      <ContextoCancelarConfirmacion.Provider value={cancelarTodas}>
      {children}
      <ConfirmDialog
        abierto={pendiente !== null}
        titulo={opciones?.titulo ?? ''}
        descripcion={opciones?.descripcion}
        textoConfirmar={opciones?.textoConfirmar}
        textoCancelar={opciones?.textoCancelar}
        destructivo={opciones?.destructivo}
        onConfirmar={() => resolver(true)}
        onCancelar={() => resolver(false)}
      />
      </ContextoCancelarConfirmacion.Provider>
    </ContextoConfirmacion.Provider>
  )
}
