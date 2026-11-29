import type { SupabaseClient } from '@supabase/supabase-js'

import type { BalanceMensual, GastoMes, IngresoMes } from './resumen.ts'

// Consultas del dashboard, mismas tablas, filtros y orden que
// obtenerGastosMes/obtenerIngresosMes y la RPC balance_mensual del legacy.

function lanzarSiError(error: { message: string } | null, contexto: string): void {
  if (error) throw new Error(`${contexto}: ${error.message}`)
}

export async function obtenerGastosMes(
  db: SupabaseClient,
  userId: string,
  anio: number,
  mes: number,
): Promise<GastoMes[]> {
  const { data, error } = await db
    .from('gastos')
    .select('*')
    .eq('user_id', userId)
    .eq('anio_periodo', anio)
    .eq('mes_periodo', mes)
    .order('fecha_gasto', { ascending: false })
  lanzarSiError(error, 'Error cargando gastos')
  return (data ?? []) as GastoMes[]
}

export async function obtenerIngresosMes(
  db: SupabaseClient,
  userId: string,
  anio: number,
  mes: number,
): Promise<IngresoMes[]> {
  const { data, error } = await db
    .from('ingresos')
    .select('*')
    .eq('user_id', userId)
    .eq('anio_periodo', anio)
    .eq('mes_periodo', mes)
    .order('fecha_ingreso', { ascending: false })
  lanzarSiError(error, 'Error cargando ingresos')
  return (data ?? []) as IngresoMes[]
}

const BALANCE_VACIO: BalanceMensual = {
  total_ingresos: 0,
  total_gastos_sin_tarjeta: 0,
  total_gastos_tarjeta: 0,
  total_gastos: 0,
  balance: 0,
}

export async function obtenerBalanceMensual(
  db: SupabaseClient,
  userId: string,
  anio: number,
  mes: number,
): Promise<BalanceMensual> {
  const { data, error } = await db.rpc('balance_mensual', {
    p_user_id: userId,
    p_anio: anio,
    p_mes: mes,
  })
  lanzarSiError(error, 'Error cargando balance')
  const fila = (data as BalanceMensual[] | null)?.[0]
  if (!fila) return BALANCE_VACIO
  return {
    total_ingresos: Number(fila.total_ingresos) || 0,
    total_gastos_sin_tarjeta: Number(fila.total_gastos_sin_tarjeta) || 0,
    total_gastos_tarjeta: Number(fila.total_gastos_tarjeta) || 0,
    total_gastos: Number(fila.total_gastos) || 0,
    balance: Number(fila.balance) || 0,
  }
}
