import { anilloFoco } from '@/components/ui/foco'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { formatearMonedaCorta, formatearPorcentaje } from '@/lib/moneda'
import type { DatasetApilado, ValorCategorizado } from '@/lib/finanzas/analytics'

import { contenidoColumnaApilada, contenidoRanking } from './tooltip-datos.ts'

// Graficos propios en React (barras con divs y tokens del sistema).
// Las series temporales (ingresos/gastos, balance/acumulado) están en curvas-temporales.tsx.

export function RankingBarras({ filas }: { filas: ValorCategorizado[] }) {
  const max = Math.max(1, ...filas.map((f) => f.value))
  return (
    <ul className="flex flex-col gap-2.5">
      {filas.map((f) => (
        <li key={f.label}>
          <Tooltip contenido={<TooltipContenidoRanking fila={f} />}>
            {({ describedBy }) => (
              <div
                tabIndex={0}
                aria-describedby={describedBy}
                className={cn('rounded-md', anilloFoco)}
              >
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate">{f.label}</span>
                  <span className="shrink-0 font-mono text-muted-foreground">
                    {formatearMonedaCorta(f.value)}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(f.value / max) * 100}%`, background: f.color }}
                  />
                </div>
              </div>
            )}
          </Tooltip>
        </li>
      ))}
    </ul>
  )
}

function TooltipContenidoRanking({ fila }: { fila: ValorCategorizado }) {
  const c = contenidoRanking(fila)
  return (
    <>
      <p className="font-medium">{c.titulo}</p>
      <p className="font-mono text-muted-foreground">{c.total}</p>
    </>
  )
}

function TooltipContenidoColumna({
  labels,
  datasets,
  totales,
  i,
}: {
  labels: string[]
  datasets: DatasetApilado[]
  totales: number[]
  i: number
}) {
  const c = contenidoColumnaApilada(labels, datasets, totales, i)
  return (
    <>
      <p className="font-medium">{c.titulo}</p>
      <p className="mb-1.5 font-mono">Total {c.total}</p>
      <ul className="flex flex-col gap-1">
        {c.filas.map((f) => (
          <li key={f.etiqueta} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-1.5">
              <span aria-hidden className="size-2 shrink-0 rounded-sm" style={{ background: f.color }} />
              <span className="truncate">{f.etiqueta}</span>
            </span>
            <span className="shrink-0 font-mono text-muted-foreground">{f.valor}</span>
          </li>
        ))}
      </ul>
      {c.nota ? <p className="mt-1.5 text-muted-foreground">{c.nota}</p> : null}
    </>
  )
}

export function BarrasApiladas({
  labels,
  datasets,
}: {
  labels: string[]
  datasets: DatasetApilado[]
}) {
  const totales = labels.map((_, i) => datasets.reduce((s, d) => s + (d.data[i] ?? 0), 0))
  const max = Math.max(1, ...totales)
  return (
    <div>
      <div className="flex h-44 items-end gap-2">
        {labels.map((label, i) => {
          const c = contenidoColumnaApilada(labels, datasets, totales, i)
          const descripcion = [
            c.titulo,
            `total ${c.total}`,
            ...c.filas.map((f) => `${f.etiqueta} ${f.valor}`),
          ].join(', ')
          return (
            <Tooltip
              key={label}
              className="flex h-full flex-1 flex-col"
              contenido={
                <TooltipContenidoColumna labels={labels} datasets={datasets} totales={totales} i={i} />
              }
            >
              {({ describedBy }) => (
                <div
                  role="group"
                  tabIndex={0}
                  aria-label={descripcion}
                  aria-describedby={describedBy}
                  className={cn('flex h-full w-full flex-col justify-end rounded-t', anilloFoco)}
                >
                  <div
                    className="flex min-w-0 flex-col-reverse overflow-hidden rounded-t"
                    style={{ height: `${Math.max((totales[i]! / max) * 100, totales[i]! > 0 ? 2 : 0)}%` }}
                  >
                    {datasets.map((d) => {
                      const v = d.data[i] ?? 0
                      if (v <= 0 || totales[i] === 0) return null
                      return (
                        <div
                          key={d.label}
                          style={{ height: `${(v / totales[i]!) * 100}%`, background: d.color }}
                        />
                      )
                    })}
                  </div>
                </div>
              )}
            </Tooltip>
          )
        })}
      </div>
      <div className="mt-1.5 flex gap-2 text-[10px] text-muted-foreground">
        {labels.map((l) => (
          <span key={l} className="min-w-0 flex-1 truncate text-center">
            {l}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {datasets.map((d) => (
          <span key={d.label} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ background: d.color }} />
            {d.label}
          </span>
        ))}
      </div>
    </div>
  )
}

export function Leyenda({ items }: { items: Array<{ label: string; clase: string }> }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden className={`size-2.5 rounded-sm ${i.clase}`} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

export function DeltaGasto({ pct, esNuevo }: { pct: number | null; esNuevo: boolean }) {
  // En gastos, subir es malo (rojo) y bajar es bueno (verde), como el legacy.
  if (esNuevo) return <span className="text-destructive">▲ nuevo</span>
  if (pct == null || pct === 0) return <span className="text-muted-foreground">=</span>
  const sube = pct > 0
  return (
    <span className={sube ? 'text-destructive' : 'text-success'}>
      {sube ? '▲' : '▼'} {formatearPorcentaje(Math.abs(pct), 0)}
    </span>
  )
}
