import { useId, useState, type CSSProperties } from 'react'

import { TooltipPanel } from '@/components/ui/tooltip-panel'
import { cn } from '@/lib/utils'

import {
  alineacionTooltip,
  anclajEtiqueta,
  DIMENSIONES_CURVA,
  dominioValores,
  escalaX,
  escalaY,
  etiquetasVisibles,
  puntosCurva,
  trazoArea,
  trazoSuavizado,
  zonasCurva,
  type AlineacionTooltip,
} from './curvas.ts'
import { Leyenda } from './graficos.tsx'
import { contenidoCurvaMes, tonoSemanticoValor, type TonoSemantico } from './tooltip-datos.ts'

// Curvas temporales en SVG propio con tokens del sistema (sin librerías de gráficos).
// Los valores son COP; no se mezclan porcentajes en el mismo eje.

export type TonoCurva = 'success' | 'destructive' | 'primary' | 'muted'

const CLASES: Record<
  TonoCurva,
  { trazo: string; relleno: string; punto: string; chip: string; texto: string }
> = {
  success: {
    trazo: 'stroke-success',
    relleno: 'fill-success/15',
    punto: 'fill-success',
    chip: 'bg-success',
    texto: 'text-success',
  },
  destructive: {
    trazo: 'stroke-destructive',
    relleno: 'fill-destructive/15',
    punto: 'fill-destructive',
    chip: 'bg-destructive',
    texto: 'text-destructive',
  },
  primary: {
    trazo: 'stroke-primary',
    relleno: 'fill-primary/15',
    punto: 'fill-primary',
    chip: 'bg-primary',
    texto: 'text-primary',
  },
  muted: {
    trazo: 'stroke-muted-foreground',
    relleno: 'fill-muted-foreground/15',
    punto: 'fill-muted-foreground',
    chip: 'bg-muted-foreground',
    texto: 'text-muted-foreground',
  },
}

export interface SerieCurva {
  nombre: string
  tono: TonoCurva
  valores: number[]
  relleno?: boolean
  discontinua?: boolean
  // Si está activo, puntos y valores del tooltip siguen el signo (>0 verde, <0 rojo, 0 neutro).
  tonoPorSigno?: boolean
}

const TRANSFORM_TOOLTIP: Record<AlineacionTooltip, string> = {
  izquierda: 'none',
  centro: 'translateX(-50%)',
  derecha: 'translateX(-100%)',
}

export function CurvasTemporales({
  etiquetas,
  series,
  ariaLabel,
  vacio,
}: {
  etiquetas: string[]
  series: SerieCurva[]
  ariaLabel: string
  vacio: string
}) {
  const idPanel = useId()
  const [mesSeleccionado, setMesSeleccionado] = useState<number | null>(null)

  if (etiquetas.length === 0 || series.length === 0) {
    return <p className="text-sm text-muted-foreground">{vacio}</p>
  }

  const dim = DIMENSIONES_CURVA
  const dom = dominioValores(series.flatMap((s) => s.valores))
  const Y = escalaY(dom, dim)
  const X = escalaX(etiquetas.length, dim)
  const visibles = new Set(etiquetasVisibles(etiquetas.length))
  const alturaUtil = dim.alto - dim.padSup - dim.padInf
  const zonas = zonasCurva(etiquetas.length, dim)

  // Un mes activo válido: si cambian las series y el índice ya no existe, no queda atascado.
  const mesActivo =
    mesSeleccionado !== null && mesSeleccionado < etiquetas.length ? mesSeleccionado : null
  const zona = mesActivo === null ? null : zonas[mesActivo]!
  const alineacion = mesActivo === null ? null : alineacionTooltip(mesActivo, etiquetas.length)
  const contenido = mesActivo === null ? null : contenidoCurvaMes(etiquetas, series, mesActivo)

  // Al salir solo se cierra si la zona que sale sigue siendo la activa (evita parpadeos entre meses).
  const salirMes = (i: number) => setMesSeleccionado((previo) => (previo === i ? null : previo))

  let posicionPanel: CSSProperties | undefined
  if (zona && alineacion) {
    const ancla =
      alineacion === 'izquierda' ? zona.x0 : alineacion === 'derecha' ? zona.x1 : (zona.x0 + zona.x1) / 2
    posicionPanel = {
      left: `${(ancla / dim.ancho) * 100}%`,
      transform: TRANSFORM_TOOLTIP[alineacion],
    }
  }

  return (
    <div>
      {/* Mismo aspect ratio que el viewBox: el SVG y las zonas HTML comparten coordenadas sin letterboxing. */}
      <div className="relative w-full" style={{ aspectRatio: `${dim.ancho} / ${dim.alto}` }}>
        <svg
          viewBox={`0 0 ${dim.ancho} ${dim.alto}`}
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={ariaLabel}
        >
          <title>{ariaLabel}</title>
          {[0, 1, 2, 3].map((g) => {
            const y = dim.padSup + alturaUtil * (g / 3)
            return (
              <line
                key={g}
                x1={dim.padIzq}
                x2={dim.ancho - dim.padDer}
                y1={y}
                y2={y}
                strokeWidth={1}
                className="stroke-border"
              />
            )
          })}
          <line
            x1={dim.padIzq}
            x2={dim.ancho - dim.padDer}
            y1={Y(0)}
            y2={Y(0)}
            strokeWidth={1}
            className="stroke-muted-foreground"
            opacity={0.6}
          />
          {series.map((s, si) => {
            const clases = CLASES[s.tono]
            const puntos = puntosCurva(s.valores, dim, dom)
            const trazo = trazoSuavizado(puntos)
            return (
              <g key={`${s.nombre}-${si}`}>
                {s.relleno && trazo && <path d={trazoArea(puntos, Y(0))} className={clases.relleno} />}
                {trazo && (
                  <path
                    d={trazo}
                    fill="none"
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={clases.trazo}
                    style={s.discontinua ? { strokeDasharray: '5 4' } : undefined}
                  />
                )}
                {puntos.map((p, i) => {
                  const tono: TonoCurva | TonoSemantico = s.tonoPorSigno
                    ? tonoSemanticoValor(s.valores[i] ?? 0)
                    : s.tono
                  return (
                    <circle
                      key={`${etiquetas[i]}-${i}`}
                      cx={p.x}
                      cy={p.y}
                      r={puntos.length === 1 ? 4 : 2.8}
                      className={CLASES[tono].punto}
                    />
                  )
                })}
              </g>
            )
          })}
          {etiquetas.map(
            (l, i) =>
              visibles.has(i) && (
                <text
                  key={`x-${i}`}
                  x={X(i)}
                  y={dim.alto - 7}
                  textAnchor={anclajEtiqueta(i, etiquetas.length)}
                  className="fill-muted-foreground text-[9.5px]"
                >
                  {l}
                </text>
              ),
          )}
        </svg>

        {zonas.map((z, i) => (
          <div
            key={`zona-${i}`}
            role="group"
            tabIndex={0}
            aria-label={`Datos de ${etiquetas[i] ?? ''}`}
            aria-describedby={mesActivo === i ? idPanel : undefined}
            onMouseEnter={() => setMesSeleccionado(i)}
            onMouseLeave={() => salirMes(i)}
            onFocus={() => setMesSeleccionado(i)}
            onBlur={() => salirMes(i)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setMesSeleccionado(null)
            }}
            className={cn(
              'absolute inset-y-0 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
              mesActivo === i && 'bg-muted/50',
            )}
            style={{
              left: `${(z.x0 / dim.ancho) * 100}%`,
              width: `${((z.x1 - z.x0) / dim.ancho) * 100}%`,
            }}
          />
        ))}

        {contenido && (
          <TooltipPanel id={idPanel} className="absolute top-0" style={posicionPanel}>
            <p className="font-medium text-foreground">{contenido.titulo}</p>
            <div className="mt-1 flex flex-col gap-1">
              {contenido.filas.map((f, k) => (
                <div key={`${f.etiqueta}-${k}`} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span aria-hidden className={cn('inline-block size-2 rounded-full', CLASES[f.tono].chip)} />
                    {f.etiqueta}
                  </span>
                  <span className={cn('font-mono', CLASES[f.tono].texto)}>{f.valor}</span>
                </div>
              ))}
            </div>
          </TooltipPanel>
        )}
      </div>
      <Leyenda items={series.map((s) => ({ label: s.nombre, clase: CLASES[s.tono].chip }))} />
    </div>
  )
}
