import type { SupabaseClient } from '@supabase/supabase-js'

import {
  clavePeriodo,
  etiquetaPeriodo,
  PERIODOS_CARGA_ANALYTICS,
  type DatosHistoricos,
  type GastoHistorico,
  type IngresoHistorico,
  type PeriodoHistorico,
} from './analytics.ts'
import type { GastoFijoConfig, IngresoFijoConfig } from './tipos.ts'

// Carga de históricos para Analytics, fiel a cargarDatosHistoricos():
// últimos N períodos, gastos/ingresos de sus años recortados a la
// ventana exacta y configs de fijos para proyección y cuotas futuras.

function lanzarSiError(error: { message: string } | null, contexto: string): void {
  if (error) throw new Error(`${contexto}: ${error.message}`)
}

const VACIO: DatosHistoricos = {
  periodos: [],
  gastos: [],
  ingresos: [],
  configGastosFijos: [],
  configIngresosFijos: [],
}

export async function cargarHistoricoAnalytics(
  db: SupabaseClient,
  userId: string,
  n = PERIODOS_CARGA_ANALYTICS,
): Promise<DatosHistoricos> {
  const { data: filasPeriodos, error } = await db
    .from('periodos')
    .select('anio, mes')
    .eq('user_id', userId)
    .order('anio', { ascending: false })
    .order('mes', { ascending: false })
    .limit(n)
  lanzarSiError(error, 'Error cargando datos históricos')
  if (!filasPeriodos || filasPeriodos.length === 0) return VACIO

  const periodos: PeriodoHistorico[] = (filasPeriodos as Array<{ anio: number; mes: number }>)
    .slice()
    .reverse()
    .map((p) => ({
      anio: p.anio,
      mes: p.mes,
      key: clavePeriodo(p.anio, p.mes),
      label: etiquetaPeriodo(p.anio, p.mes),
    }))

  const anios = [...new Set(periodos.map((p) => p.anio))]
  const keys = new Set(periodos.map((p) => p.key))

  const [gastosRes, ingresosRes, cfgGastosRes, cfgIngresosRes] = await Promise.all([
    db
      .from('gastos')
      .select(
        'nombre, monto, tipo_de_gasto, gasto_fijo_variable, gastos_con_tarjeta, cuotas, recaudado_pagado, fecha_gasto, mes_periodo, anio_periodo, gasto_anual_id',
      )
      .eq('user_id', userId)
      .in('anio_periodo', anios),
    db
      .from('ingresos')
      .select('nombre, monto, tipo_de_ingreso, ingreso_fijo_variable, mes_periodo, anio_periodo')
      .eq('user_id', userId)
      .in('anio_periodo', anios),
    db.from('config_gastos_fijos').select('*').eq('user_id', userId),
    db.from('config_ingresos_fijos').select('*').eq('user_id', userId),
  ])
  lanzarSiError(gastosRes.error, 'Error cargando datos históricos')
  lanzarSiError(ingresosRes.error, 'Error cargando datos históricos')
  lanzarSiError(cfgGastosRes.error, 'Error cargando datos históricos')
  lanzarSiError(cfgIngresosRes.error, 'Error cargando datos históricos')

  const enVentana = (r: { anio_periodo: number; mes_periodo: number }) =>
    keys.has(clavePeriodo(r.anio_periodo, r.mes_periodo))

  return {
    periodos,
    gastos: ((gastosRes.data ?? []) as GastoHistorico[]).filter(enVentana),
    ingresos: ((ingresosRes.data ?? []) as IngresoHistorico[]).filter(enVentana),
    configGastosFijos: (cfgGastosRes.data ?? []) as GastoFijoConfig[],
    configIngresosFijos: (cfgIngresosRes.data ?? []) as IngresoFijoConfig[],
  }
}
