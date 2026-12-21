import { fechaPrimeroDelMes } from './periodo.ts'
import type {
  CuotaPlanAnual,
  GastoAnual,
  GastoInsert,
  GastoVinculado,
} from './tipos.ts'

// Logica pura de gastos anuales, fiel a js/gastos-anuales.js:
// progreso por anual, resumen general, distribución automatica del
// plan en cuotas y validación de que el plan sume el monto total.

export const CATEGORIA_GASTO_ANUAL = 'Gasto anual'

// Paridad con js/gastos.js: un gasto materializado desde un plan anual no se
// borra desde el mes; se gestiona en Gastos anuales.
export const AVISO_GASTO_DE_PLAN_ANUAL =
  'Este gasto proviene de un plan anual. Elimínalo desde Gastos anuales.'

export function esGastoDePlanAnual(gasto: { gasto_anual_id?: string | null }): boolean {
  return Boolean(gasto.gasto_anual_id)
}

export interface ProgresoAnual {
  pagadas: number
  totalCuotas: number
  sumaPlan: number
  pagado: number
  pendiente: number
  porcentaje: number
}

export function progresoAnual(
  anual: GastoAnual,
  plan: readonly CuotaPlanAnual[],
  vinculados: readonly GastoVinculado[],
): ProgresoAnual {
  const pagados = vinculados.filter((v) => v.recaudado_pagado)
  const pagado = pagados.reduce((s, v) => s + Number(v.monto || 0), 0)
  const montoTotal = Number(anual.monto_total || 0)
  return {
    pagadas: pagados.length,
    totalCuotas: plan.length,
    sumaPlan: plan.reduce((s, p) => s + Number(p.monto || 0), 0),
    pagado,
    pendiente: Math.max(montoTotal - pagado, 0),
    porcentaje: montoTotal > 0 ? Math.min((pagado / montoTotal) * 100, 100) : 0,
  }
}

export interface ResumenAnuales {
  cantidad: number
  totalMonto: number
  totalPagado: number
  pendiente: number
}

export function resumenAnuales(
  anuales: readonly GastoAnual[],
  vinculados: readonly GastoVinculado[],
): ResumenAnuales {
  const totalMonto = anuales.reduce((s, g) => s + Number(g.monto_total || 0), 0)
  const totalPagado = vinculados
    .filter((v) => v.recaudado_pagado)
    .reduce((s, v) => s + Number(v.monto || 0), 0)
  return {
    cantidad: anuales.length,
    totalMonto,
    totalPagado,
    pendiente: Math.max(totalMonto - totalPagado, 0),
  }
}

// Distribuye el total en N cuotas mensuales consecutivas: todas con
// floor(total/N) y el resto sumado a la última, como distribuirAutomatico().
export function distribuirAutomaticamente(
  total: number,
  numCuotas: number,
  mesInicio: number,
  anioInicio: number,
): CuotaPlanAnual[] {
  const num = Math.max(1, Math.trunc(numCuotas) || 1)
  const montoPorCuota = Math.floor(total / num)
  const resto = total - montoPorCuota * num
  const plan: CuotaPlanAnual[] = []
  for (let i = 0; i < num; i++) {
    const offset = mesInicio - 1 + i
    plan.push({
      mes_periodo: (offset % 12) + 1,
      anio_periodo: anioInicio + Math.floor(offset / 12),
      monto: i === num - 1 ? montoPorCuota + resto : montoPorCuota,
    })
  }
  return plan
}

export function sumaPlan(plan: readonly CuotaPlanAnual[]): number {
  return plan.reduce((s, p) => s + (Number(p.monto) || 0), 0)
}

export function validarGastoAnual(
  nombre: string,
  montoTotal: number,
  plan: readonly CuotaPlanAnual[],
): string | null {
  if (!nombre.trim() || montoTotal <= 0) return 'Completa nombre y monto total'
  if (plan.length === 0) return 'Agrega al menos una cuota al plan'
  if (Math.abs(sumaPlan(plan) - montoTotal) >= 1) {
    return 'La suma del plan no coincide con el monto total'
  }
  return null
}

// Al regenerar el plan solo se crean gastos para periodos que YA
// existen; el resto queda pendiente y se materializa al crear el mes.
export function gastosDesdePlan(
  plan: readonly CuotaPlanAnual[],
  periodosExistentes: ReadonlySet<string>,
  userId: string,
  gastoAnualId: string,
  nombre: string,
): GastoInsert[] {
  return plan
    .filter((p) => periodosExistentes.has(`${p.anio_periodo}-${p.mes_periodo}`))
    .map((p) => ({
      user_id: userId,
      nombre,
      monto: p.monto,
      tipo_de_gasto: CATEGORIA_GASTO_ANUAL,
      gasto_fijo_variable: 'Fijo' as const,
      prioridad: 'Media',
      recaudado_pagado: false as const,
      fecha_gasto: fechaPrimeroDelMes(p.anio_periodo, p.mes_periodo),
      mes_periodo: p.mes_periodo,
      anio_periodo: p.anio_periodo,
      gasto_anual_id: gastoAnualId,
    }))
}
