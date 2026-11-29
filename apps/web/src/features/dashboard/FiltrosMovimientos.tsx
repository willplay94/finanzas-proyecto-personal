import { useId, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'

import {
  SIN_TARJETA,
  type EstadoGasto,
  type EstadoIngreso,
  type FiltroCuotas,
  type FiltrosGastos,
  type FiltrosIngresos,
  type OpcionesGastos,
  type OpcionesIngresos,
} from './filtros-movimientos.ts'

// Panel de filtros de la sección de gastos o de ingresos del Dashboard.
// Es controlado: el estado vive en la sección y este panel solo lo presenta.
type Comun = {
  activos: boolean
  onLimpiar: () => void
}

export type FiltrosMovimientosProps =
  | (Comun & {
      tipo: 'gastos'
      filtros: FiltrosGastos
      opciones: OpcionesGastos
      onCambiar: (f: FiltrosGastos) => void
    })
  | (Comun & {
      tipo: 'ingresos'
      filtros: FiltrosIngresos
      opciones: OpcionesIngresos
      onCambiar: (f: FiltrosIngresos) => void
    })

const CLASE_ETIQUETA = 'text-xs font-medium text-muted-foreground'

function Campo({ id, etiqueta, children }: { id: string; etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={CLASE_ETIQUETA}>
        {etiqueta}
      </label>
      {children}
    </div>
  )
}

export function FiltrosMovimientos(props: FiltrosMovimientosProps) {
  const base = useId()
  const tituloId = `${base}-titulo`
  const id = (nombre: string) => `${base}-${nombre}`

  return (
    <section aria-labelledby={tituloId} className="flex flex-col gap-3 rounded-md border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={tituloId} className="text-sm font-semibold text-foreground">
          Filtros y búsqueda
        </h3>
        {props.activos && (
          <Button variant="outline" size="sm" onClick={props.onLimpiar} aria-label="Limpiar todos los filtros">
            Limpiar filtros
          </Button>
        )}
      </div>

      {props.tipo === 'gastos' ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Campo id={id('texto')} etiqueta="Buscar">
            <Input
              id={id('texto')}
              type="search"
              placeholder="Buscar gasto"
              aria-label="Buscar gasto por nombre o categoría"
              value={props.filtros.texto}
              onChange={(e) => props.onCambiar({ ...props.filtros, texto: e.target.value })}
            />
          </Campo>
          <SelectorCategoria
            id={id('categoria')}
            valor={props.filtros.categoria}
            opciones={props.opciones.categorias}
            onCambiar={(categoria) => props.onCambiar({ ...props.filtros, categoria })}
          />
          <Campo id={id('estado')} etiqueta="Estado de pago">
            <NativeSelect
              id={id('estado')}
              className="select-ventana-oscura"
              aria-label="Estado de pago del gasto"
              value={props.filtros.estado}
              onChange={(e) => props.onCambiar({ ...props.filtros, estado: e.target.value as EstadoGasto })}
            >
              <option value="">Todos</option>
              <option value="pagado">Pagado</option>
              <option value="no_pagado">No pagado</option>
            </NativeSelect>
          </Campo>
          <Campo id={id('prioridad')} etiqueta="Prioridad">
            <NativeSelect
              id={id('prioridad')}
              className="select-ventana-oscura"
              aria-label="Filtrar por prioridad"
              value={props.filtros.prioridad}
              onChange={(e) => props.onCambiar({ ...props.filtros, prioridad: e.target.value })}
            >
              <option value="">Todas las prioridades</option>
              {props.opciones.prioridades.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </NativeSelect>
          </Campo>
          <Campo id={id('cuotas')} etiqueta="Cuotas">
            <NativeSelect
              id={id('cuotas')}
              className="select-ventana-oscura"
              aria-label="Filtrar por cuotas"
              value={props.filtros.cuotas}
              onChange={(e) => props.onCambiar({ ...props.filtros, cuotas: e.target.value as FiltroCuotas })}
            >
              <option value="">Todas</option>
              <option value="con">Con cuotas</option>
              <option value="sin">Sin cuotas</option>
            </NativeSelect>
          </Campo>
          <Campo id={id('tarjeta')} etiqueta="Tarjeta">
            <NativeSelect
              id={id('tarjeta')}
              className="select-ventana-oscura"
              aria-label="Filtrar por tarjeta"
              value={props.filtros.tarjeta}
              onChange={(e) => props.onCambiar({ ...props.filtros, tarjeta: e.target.value })}
            >
              <option value="">Todas las tarjetas</option>
              <option value={SIN_TARJETA}>Sin tarjeta</option>
              {props.opciones.tarjetas.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </NativeSelect>
          </Campo>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Campo id={id('texto')} etiqueta="Buscar">
            <Input
              id={id('texto')}
              type="search"
              placeholder="Buscar ingreso"
              aria-label="Buscar ingreso por nombre o categoría"
              value={props.filtros.texto}
              onChange={(e) => props.onCambiar({ ...props.filtros, texto: e.target.value })}
            />
          </Campo>
          <SelectorCategoria
            id={id('categoria')}
            valor={props.filtros.categoria}
            opciones={props.opciones.categorias}
            onCambiar={(categoria) => props.onCambiar({ ...props.filtros, categoria })}
          />
          <Campo id={id('estado')} etiqueta="Estado de cobro">
            <NativeSelect
              id={id('estado')}
              className="select-ventana-oscura"
              aria-label="Estado de cobro del ingreso"
              value={props.filtros.estado}
              onChange={(e) => props.onCambiar({ ...props.filtros, estado: e.target.value as EstadoIngreso })}
            >
              <option value="">Todos</option>
              <option value="recibido">Recibido</option>
              <option value="no_recibido">No recibido</option>
            </NativeSelect>
          </Campo>
        </div>
      )}
    </section>
  )
}

function SelectorCategoria({
  id,
  valor,
  opciones,
  onCambiar,
}: {
  id: string
  valor: string
  opciones: string[]
  onCambiar: (categoria: string) => void
}) {
  return (
    <Campo id={id} etiqueta="Categoría">
      <NativeSelect
        id={id}
        className="select-ventana-oscura"
        aria-label="Filtrar por categoría"
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
      >
        <option value="">Todas las categorías</option>
        {opciones.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </NativeSelect>
    </Campo>
  )
}
