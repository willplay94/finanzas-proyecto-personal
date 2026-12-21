import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { agregarAviso, sinAvisoConMensaje, sinTransitorios, type AvisoItem } from '@/components/ui/avisos-estado'
import { ContextoAviso, type ApiAviso, type OpcionesAviso, type VarianteAviso } from '@/components/ui/use-aviso'
import { cn } from '@/lib/utils'

// Avisos del sistema de diseño.
//
//  - <Aviso variante="error|exito|info" onCerrar?>: tarjeta con icono y rol correcto
//    (error → role="alert", resto → role="status"). Sirve también en línea.
//  - <AvisosProvider> (en App.tsx) + useAviso(): avisos flotantes fijos abajo a la
//    derecha (abajo y a todo el ancho en móvil), visibles aunque la acción ocurra a
//    mitad de página. Los de éxito e info se cierran solos a los 5 s; los errores no.
//    Con { persistente: true } un aviso no se cierra solo ni lo borra `limpiar()`:
//    úsalo para lo que el usuario debe leer sí o sí.
//      const aviso = useAviso()
//      aviso.exito('Gasto fijo creado')   aviso.error(err.message)
//      aviso.info('Ya tienes otra compra…', { persistente: true })
//    Los errores de validación de un formulario siguen dentro del formulario.
// Solo tokens: el color vive en el icono y el filo izquierdo; el texto es foreground.

const ESTILOS: Record<VarianteAviso, { filo: string; icono: string; Icono: typeof Info }> = {
  error: { filo: 'border-l-destructive', icono: 'text-destructive', Icono: CircleAlert },
  exito: { filo: 'border-l-success', icono: 'text-success', Icono: CircleCheck },
  info: { filo: 'border-l-primary', icono: 'text-primary', Icono: Info },
}

interface AvisoProps {
  variante: VarianteAviso
  children: ReactNode
  /** Si se pasa, muestra el botón de cerrar. */
  onCerrar?: () => void
  className?: string
}

export function Aviso({ variante, children, onCerrar, className }: AvisoProps) {
  const { filo, icono, Icono } = ESTILOS[variante]
  return (
    <div
      role={variante === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-md border border-l-4 border-border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-lg',
        filo,
        className,
      )}
    >
      <Icono className={cn('mt-0.5 size-4 shrink-0', icono)} aria-hidden />
      <div className="min-w-0 flex-1 break-words">{children}</div>
      {onCerrar && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-my-1.5 -mr-2 size-7"
          aria-label="Cerrar aviso"
          onClick={onCerrar}
        >
          <X aria-hidden />
        </Button>
      )}
    </div>
  )
}

const AUTOCIERRE_MS = 5000
const MAXIMO_VISIBLES = 4

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<AvisoItem[]>([])
  const siguienteId = useRef(1)
  const temporizadores = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const cerrar = useCallback((id: number) => {
    const t = temporizadores.current.get(id)
    if (t !== undefined) clearTimeout(t)
    temporizadores.current.delete(id)
    setItems((previos) => previos.filter((a) => a.id !== id))
  }, [])

  const quitarTemporizadores = useCallback((quitados: readonly AvisoItem[]) => {
    for (const viejo of quitados) {
      const t = temporizadores.current.get(viejo.id)
      if (t !== undefined) clearTimeout(t)
      temporizadores.current.delete(viejo.id)
    }
  }, [])

  const mostrar = useCallback(
    (variante: VarianteAviso, mensaje: string, opciones?: OpcionesAviso) => {
      const id = siguienteId.current++
      const persistente = opciones?.persistente === true
      setItems((previos) => {
        const cambio = agregarAviso(previos, { id, variante, mensaje, persistente }, MAXIMO_VISIBLES)
        quitarTemporizadores(cambio.quitados)
        return cambio.items
      })
      if (variante !== 'error' && !persistente) {
        temporizadores.current.set(
          id,
          setTimeout(() => cerrar(id), AUTOCIERRE_MS),
        )
      }
    },
    [cerrar, quitarTemporizadores],
  )

  const limpiar = useCallback(() => {
    setItems((previos) => {
      const cambio = sinTransitorios(previos)
      quitarTemporizadores(cambio.quitados)
      return cambio.items
    })
  }, [quitarTemporizadores])

  const retirar = useCallback(
    (mensaje: string) => {
      setItems((previos) => {
        const cambio = sinAvisoConMensaje(previos, mensaje)
        quitarTemporizadores(cambio.quitados)
        return cambio.items
      })
    },
    [quitarTemporizadores],
  )

  useEffect(() => {
    const mapa = temporizadores.current
    return () => {
      for (const t of mapa.values()) clearTimeout(t)
      mapa.clear()
    }
  }, [])

  const api = useMemo<ApiAviso>(
    () => ({
      exito: (m, o) => mostrar('exito', m, o),
      error: (m, o) => mostrar('error', m, o),
      info: (m, o) => mostrar('info', m, o),
      limpiar,
      retirar,
    }),
    [mostrar, limpiar, retirar],
  )

  return (
    <ContextoAviso.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex max-h-screen flex-col items-stretch gap-2 overflow-y-auto sm:inset-x-auto sm:right-4 sm:w-96"
        data-avisos
      >
        {items.map((a) => (
          <Aviso
            key={a.id}
            variante={a.variante}
            className="pointer-events-auto"
            onCerrar={() => cerrar(a.id)}
          >
            {a.mensaje}
          </Aviso>
        ))}
      </div>
    </ContextoAviso.Provider>
  )
}
