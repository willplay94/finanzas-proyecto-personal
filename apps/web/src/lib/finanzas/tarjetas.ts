import type { GastoMes } from './resumen.ts'
import type { Tarjeta } from './tipos.ts'

// Logica pura de la pantalla Tarjetas, fiel a js/tarjetas-page.js:
// totales del mes por tarjeta, duplicados por nombre, filtros de gastos.

export interface TotalTarjeta {
  total: number
  cantidad: number
}

export function totalesPorTarjeta(
  gastos: readonly GastoMes[],
): Map<string, TotalTarjeta> {
  const mapa = new Map<string, TotalTarjeta>()
  for (const g of gastos) {
    if (!g.gastos_con_tarjeta) continue
    const actual = mapa.get(g.gastos_con_tarjeta) ?? { total: 0, cantidad: 0 }
    actual.total += Number(g.monto || 0)
    actual.cantidad += 1
    mapa.set(g.gastos_con_tarjeta, actual)
  }
  return mapa
}

// Duplicado por nombre sin distinguir mayusculas, ignorando la tarjeta
// que se esta editando.
export function esNombreDuplicado(
  tarjetas: readonly Tarjeta[],
  nombre: string,
  idActual: string | null,
): boolean {
  const buscado = nombre.trim().toLowerCase()
  return tarjetas.some(
    (t) => t.nombre.trim().toLowerCase() === buscado && t.id !== idActual,
  )
}

export function validarTarjeta(
  nombre: string,
  diaCorte: number,
  tarjetas: readonly Tarjeta[],
  idActual: string | null,
): string | null {
  if (!nombre.trim() || !diaCorte) return 'Completa los campos obligatorios'
  if (esNombreDuplicado(tarjetas, nombre, idActual)) {
    return 'Ya existe una tarjeta con ese nombre'
  }
  return null
}

export interface FiltrosGastosTarjeta {
  categoria: string
  tipo: string
  nombre: string
  pagado: string
  texto: string
}

export const FILTROS_TARJETA_VACIOS: FiltrosGastosTarjeta = {
  categoria: '',
  tipo: '',
  nombre: '',
  pagado: '',
  texto: '',
}

export function filtrarGastosTarjeta(
  gastos: readonly GastoMes[],
  filtros: FiltrosGastosTarjeta,
): GastoMes[] {
  let filtrados = gastos.filter((g) => !!g.gastos_con_tarjeta)
  if (filtros.categoria) filtrados = filtrados.filter((g) => g.tipo_de_gasto === filtros.categoria)
  if (filtros.tipo) filtrados = filtrados.filter((g) => g.gasto_fijo_variable === filtros.tipo)
  if (filtros.nombre) filtrados = filtrados.filter((g) => g.gastos_con_tarjeta === filtros.nombre)
  if (filtros.pagado === 'pagado') filtrados = filtrados.filter((g) => g.recaudado_pagado === true)
  if (filtros.pagado === 'no_pagado') {
    filtrados = filtrados.filter((g) => g.recaudado_pagado !== true)
  }
  const texto = filtros.texto.trim().toLowerCase()
  if (texto) {
    filtrados = filtrados.filter((g) => (g.nombre || '').toLowerCase().includes(texto))
  }
  return filtrados
}

export function agruparFijosVariables(gastos: readonly GastoMes[]): {
  fijos: GastoMes[]
  variables: GastoMes[]
} {
  return {
    fijos: gastos.filter((g) => g.gasto_fijo_variable === 'Fijo'),
    variables: gastos.filter((g) => g.gasto_fijo_variable === 'Variable'),
  }
}
