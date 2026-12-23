import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

import { cn } from '@/lib/utils'

import { anilloFoco } from './foco'

// Bloque desplegable sin dependencias (patrón disclosure de WAI-ARIA).
// El disparador es un <button type="button"> con `aria-expanded` y `aria-controls`
// hacia la región de contenido, que se oculta con el atributo `hidden` mientras
// está cerrado. La región lleva `role="region"` y `aria-labelledby` al botón salvo
// que `comoRegion` sea false (útil si hay muchos bloques abiertos a la vez y se
// saturarían los puntos de referencia del lector de pantalla). Teclado: Enter y Espacio
// nativos del botón. Contenido del botón: solo texto o elementos no interactivos.
// Uso no controlado (`abiertoInicial`, cerrado por defecto) o controlado
// (`abierto` + `onCambiar`); el modo se fija en el primer render y no debe cambiar
// durante la vida del componente. `comoEncabezado` envuelve el botón en h2..h4 para
// que el bloque figure en la estructura de encabezados (el botón no contiene el h).
// `resumen` queda siempre visible entre el botón y la región oculta (p. ej. una
// barra de progreso y cifras). No hay tests DOM: la validación es funcional en navegador.

interface DesplegableProps {
  /** Contenido del disparador (no interactivo). El chevron se añade solo. */
  encabezado: ReactNode
  /**
   * Texto accesible del botón; si se omite, se usa el contenido de `encabezado`.
   * Debe contener el texto visible del encabezado (WCAG 2.5.3, etiqueta en el nombre).
   */
  etiqueta?: string
  /** Contenido que se muestra solo al desplegar. */
  children: ReactNode
  /** Contenido siempre visible, fuera del botón y de la región oculta. */
  resumen?: ReactNode
  /** Envuelve el botón en un encabezado de este nivel. */
  comoEncabezado?: 2 | 3 | 4
  /** Estado inicial en modo no controlado. Por defecto, false (cerrado). */
  abiertoInicial?: boolean
  /** Modo controlado: si se pasa, manda sobre el estado interno. */
  abierto?: boolean
  onCambiar?: (abierto: boolean) => void
  /** Si es false, la región de contenido no lleva role="region". Por defecto, true. */
  comoRegion?: boolean
  className?: string
  /** Clases del botón disparador. */
  classNameEncabezado?: string
  /** Clases de la región de contenido. */
  classNameContenido?: string
}

export function Desplegable({
  encabezado,
  etiqueta,
  children,
  resumen,
  comoEncabezado,
  abiertoInicial = false,
  abierto,
  onCambiar,
  comoRegion = true,
  className,
  classNameEncabezado,
  classNameContenido,
}: DesplegableProps) {
  const idBoton = useId()
  const idRegion = useId()
  const [interno, setInterno] = useState(abiertoInicial)
  const [controlado] = useState(abierto !== undefined)
  const controladoInicial = useRef(controlado)
  useEffect(() => {
    if (import.meta.env.DEV && controladoInicial.current !== (abierto !== undefined)) {
      console.warn(
        'Desplegable: el modo controlado/no controlado cambió tras el primer render; se mantiene el inicial.',
      )
    }
  }, [abierto])
  const estaAbierto = controlado ? (abierto ?? false) : interno

  function alternar() {
    const siguiente = !estaAbierto
    if (!controlado) setInterno(siguiente)
    onCambiar?.(siguiente)
  }

  const boton = (
    <button
      type="button"
      id={idBoton}
      aria-expanded={estaAbierto}
      aria-controls={idRegion}
      aria-label={etiqueta}
      onClick={alternar}
      className={cn(
        'flex w-full items-center justify-between gap-3 rounded-md text-left',
        anilloFoco,
        classNameEncabezado,
      )}
    >
      <span className="min-w-0">{encabezado}</span>
      <ChevronDown
        aria-hidden
        className={cn(
          'size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
          estaAbierto && 'rotate-180',
        )}
      />
    </button>
  )

  const Encabezado = comoEncabezado ? (`h${comoEncabezado}` as 'h2' | 'h3' | 'h4') : null

  return (
    <div className={className}>
      {Encabezado ? <Encabezado>{boton}</Encabezado> : boton}
      {resumen}
      <div
        id={idRegion}
        role={comoRegion ? 'region' : undefined}
        aria-labelledby={comoRegion ? idBoton : undefined}
        hidden={!estaAbierto}
        className={classNameContenido}
      >
        {children}
      </div>
    </div>
  )
}
