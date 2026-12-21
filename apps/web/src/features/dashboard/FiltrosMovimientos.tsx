import { useId } from 'react'

import { Button } from '@/components/ui/button'
import { CampoFiltro as Campo } from '@/components/ui/campo'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { tipografia } from '@/components/ui/tipografia'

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

export function FiltrosMovimientos(props: FiltrosMovimientosProps) {
  const base = useId()
  const tituloId = `${base}-titulo`
  const id = (nombre: string) => `${base}-${nombre}`

  return (
    <section aria-labelledby={tituloId} className="flex flex-col gap-3 rounded-md border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={tituloId} className={tipografia.etiqueta}>
          Filtros y búsqueda
        </h3>
        {props.activos && (
          <Button variant="outline" size="sm" onClick={props.onLimpiar}>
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
              placeholder="Nombre o categoría"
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
              placeholder="Nombre o categoría"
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
