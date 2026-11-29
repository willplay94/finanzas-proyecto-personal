// Filtros locales del Dashboard (búsqueda, categoría, estado, prioridad,
// cuotas y tarjeta). Son lógica de presentación: no recalculan balances,
// pagado/recibido ni totales del núcleo. Las filas de entrada no se mutan.
// Convención: '' = todos en todos los filtros.

import { parsearCuotas } from '../../lib/finanzas/cuotas.ts'
import { categoriasUnicasOrdenadas } from '../../lib/finanzas/fijos.ts'
import type { GastoMes, IngresoMes } from '../../lib/finanzas/resumen.ts'

export type EstadoGasto = '' | 'pagado' | 'no_pagado'
export type EstadoIngreso = '' | 'recibido' | 'no_recibido'
export type FiltroCuotas = '' | 'con' | 'sin'

// Valor interno del selector de tarjeta para «sin tarjeta». Es un texto seguro
// para <option value> y poco probable como nombre real de tarjeta.
export const SIN_TARJETA = '__finanzas_sin_tarjeta__'

export interface FiltrosGastos {
  texto: string
  categoria: string
  estado: EstadoGasto
  prioridad: string
  cuotas: FiltroCuotas
  tarjeta: string
}

export interface FiltrosIngresos {
  texto: string
  categoria: string
  estado: EstadoIngreso
}

export interface OpcionesGastos {
  categorias: string[]
  prioridades: string[]
  tarjetas: string[]
}

export interface OpcionesIngresos {
  categorias: string[]
}

export const FILTROS_GASTOS_INICIALES: FiltrosGastos = {
  texto: '',
  categoria: '',
  estado: '',
  prioridad: '',
  cuotas: '',
  tarjeta: '',
}

export const FILTROS_INGRESOS_INICIALES: FiltrosIngresos = {
  texto: '',
  categoria: '',
  estado: '',
}

// Minúsculas, sin tildes ni diacríticos y sin espacios en los extremos.
export function normalizarTexto(valor: string | null | undefined): string {
  return (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function coincideTexto(consulta: string, ...campos: Array<string | null | undefined>): boolean {
  if (consulta === '') return true
  return campos.some((campo) => normalizarTexto(campo).includes(consulta))
}

// Valor sin espacios en los extremos; null/undefined o solo espacios = null.
function valorLimpio(valor: string | null | undefined): string | null {
  const limpio = (valor ?? '').trim()
  return limpio === '' ? null : limpio
}

// Nombre de tarjeta de un gasto; null/undefined/'' = sin tarjeta.
function tarjetaDeGasto(g: GastoMes): string | null {
  return valorLimpio(g.gastos_con_tarjeta)
}

export function filtrarGastos(filas: readonly GastoMes[], f: FiltrosGastos): GastoMes[] {
  const consulta = normalizarTexto(f.texto)
  const tarjetaElegida = f.tarjeta.trim()
  return filas.filter((g) => {
    if (!coincideTexto(consulta, g.nombre, g.tipo_de_gasto)) return false
    if (f.categoria !== '' && valorLimpio(g.tipo_de_gasto) !== f.categoria) return false
    if (f.estado === 'pagado' && g.recaudado_pagado !== true) return false
    if (f.estado === 'no_pagado' && g.recaudado_pagado === true) return false
    if (f.prioridad !== '' && valorLimpio(g.prioridad) !== f.prioridad) return false
    if (f.cuotas === 'con' && parsearCuotas(g.cuotas) === null) return false
    if (f.cuotas === 'sin' && parsearCuotas(g.cuotas) !== null) return false
    if (tarjetaElegida === SIN_TARJETA && tarjetaDeGasto(g) !== null) return false
    if (
      tarjetaElegida !== '' &&
      tarjetaElegida !== SIN_TARJETA &&
      tarjetaDeGasto(g) !== tarjetaElegida
    ) {
      return false
    }
    return true
  })
}

export function filtrarIngresos(filas: readonly IngresoMes[], f: FiltrosIngresos): IngresoMes[] {
  const consulta = normalizarTexto(f.texto)
  return filas.filter((i) => {
    if (!coincideTexto(consulta, i.nombre, i.tipo_de_ingreso)) return false
    if (f.categoria !== '' && valorLimpio(i.tipo_de_ingreso) !== f.categoria) return false
    if (f.estado === 'recibido' && i.recaudado_pagado !== true) return false
    if (f.estado === 'no_recibido' && i.recaudado_pagado === true) return false
    return true
  })
}

export function hayFiltrosGastoActivos(f: FiltrosGastos): boolean {
  return (
    f.texto.trim() !== '' ||
    f.categoria !== '' ||
    f.estado !== '' ||
    f.prioridad !== '' ||
    f.cuotas !== '' ||
    f.tarjeta !== ''
  )
}

export function hayFiltrosIngresoActivos(f: FiltrosIngresos): boolean {
  return f.texto.trim() !== '' || f.categoria !== '' || f.estado !== ''
}

// Opciones dinámicas: solo valores presentes en los datos del período,
// sin duplicados y ordenados.
export function opcionesGastos(filas: readonly GastoMes[]): OpcionesGastos {
  return {
    categorias: categoriasUnicasOrdenadas(filas.map((g) => valorLimpio(g.tipo_de_gasto))),
    prioridades: categoriasUnicasOrdenadas(filas.map((g) => valorLimpio(g.prioridad))),
    tarjetas: categoriasUnicasOrdenadas(filas.map(tarjetaDeGasto)),
  }
}

export function opcionesIngresos(filas: readonly IngresoMes[]): OpcionesIngresos {
  return {
    categorias: categoriasUnicasOrdenadas(filas.map((i) => valorLimpio(i.tipo_de_ingreso))),
  }
}
