import type { SupabaseClient } from '@supabase/supabase-js'

import { CATEGORIA_GASTO_ANUAL, gastosDesdePlan } from './anuales.ts'
import type {
  CuotaPlanAnual,
  GastoAnual,
  GastoAnualDatos,
  GastoVinculado,
  PlanAnualFila,
} from './tipos.ts'

// Datos de la pantalla Gastos anuales, fiel a js/gastos-anuales.js:
// la categoria protegida "Gasto anual" se asegura al entrar y al
// guardar se regenera el plan: se borra plan y gastos vinculados, se
// inserta el plan nuevo y solo se crean gastos en periodos existentes.

function lanzarSiError(error: { message: string } | null, contexto: string): void {
  if (error) throw new Error(`${contexto}: ${error.message}`)
}

export async function asegurarCategoriaAnual(
  db: SupabaseClient,
  userId: string,
): Promise<void> {
  const { data: existente, error: errBusqueda } = await db
    .from('categorias_gasto')
    .select('id')
    .eq('user_id', userId)
    .ilike('nombre', CATEGORIA_GASTO_ANUAL)
    .maybeSingle()
  lanzarSiError(errBusqueda, 'Error comprobando la categoría Gasto anual')
  if (existente) return

  const { error } = await db.from('categorias_gasto').insert({
    user_id: userId,
    nombre: CATEGORIA_GASTO_ANUAL,
    color: '#0EA5E9',
    icono: '📆',
    activa: true,
  })
  lanzarSiError(error, 'Error creando la categoría Gasto anual')
}

export interface DatosAnuales {
  anuales: GastoAnual[]
  planesPorAnual: Map<string, PlanAnualFila[]>
  vinculadosPorAnual: Map<string, GastoVinculado[]>
}

export async function cargarDatosAnuales(
  db: SupabaseClient,
  userId: string,
): Promise<DatosAnuales> {
  const { data, error } = await db
    .from('gastos_anuales')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  lanzarSiError(error, 'Error al cargar gastos anuales')
  const anuales = (data ?? []) as GastoAnual[]

  const planesPorAnual = new Map<string, PlanAnualFila[]>()
  const vinculadosPorAnual = new Map<string, GastoVinculado[]>()
  if (anuales.length === 0) return { anuales, planesPorAnual, vinculadosPorAnual }

  const ids = anuales.map((g) => g.id)
  const [planesRes, vinculadosRes] = await Promise.all([
    db
      .from('gastos_anuales_plan')
      .select('*')
      .in('gasto_anual_id', ids)
      .order('anio_periodo')
      .order('mes_periodo'),
    db
      .from('gastos')
      .select('id, gasto_anual_id, recaudado_pagado, monto, mes_periodo, anio_periodo')
      .in('gasto_anual_id', ids),
  ])
  lanzarSiError(planesRes.error, 'Error cargando planes anuales')
  lanzarSiError(vinculadosRes.error, 'Error cargando gastos vinculados')

  for (const p of (planesRes.data ?? []) as PlanAnualFila[]) {
    const lista = planesPorAnual.get(p.gasto_anual_id) ?? []
    lista.push(p)
    planesPorAnual.set(p.gasto_anual_id, lista)
  }
  for (const v of (vinculadosRes.data ?? []) as GastoVinculado[]) {
    const lista = vinculadosPorAnual.get(v.gasto_anual_id) ?? []
    lista.push(v)
    vinculadosPorAnual.set(v.gasto_anual_id, lista)
  }
  return { anuales, planesPorAnual, vinculadosPorAnual }
}

async function regenerarPlanYGastos(
  db: SupabaseClient,
  userId: string,
  gastoAnualId: string,
  plan: readonly CuotaPlanAnual[],
  nombre: string,
): Promise<void> {
  const { error: errDelPlan } = await db
    .from('gastos_anuales_plan')
    .delete()
    .eq('gasto_anual_id', gastoAnualId)
  lanzarSiError(errDelPlan, 'Error al guardar plan')
  const { error: errDelGastos } = await db
    .from('gastos')
    .delete()
    .eq('gasto_anual_id', gastoAnualId)
  lanzarSiError(errDelGastos, 'Error al guardar plan')

  const filasPlan = plan.map((p) => ({
    gasto_anual_id: gastoAnualId,
    mes_periodo: p.mes_periodo,
    anio_periodo: p.anio_periodo,
    monto: p.monto,
  }))
  const { error: errPlan } = await db.from('gastos_anuales_plan').insert(filasPlan)
  lanzarSiError(errPlan, 'Error al guardar plan')

  const { data: periodos, error: errPeriodos } = await db
    .from('periodos')
    .select('anio, mes')
    .eq('user_id', userId)
  lanzarSiError(errPeriodos, 'Error comprobando períodos existentes')
  const existentes = new Set(
    ((periodos ?? []) as Array<{ anio: number; mes: number }>).map((p) => `${p.anio}-${p.mes}`),
  )

  const nuevos = gastosDesdePlan(plan, existentes, userId, gastoAnualId, nombre)
  for (const gasto of nuevos) {
    const { error: errGasto } = await db.from('gastos').insert(gasto)
    lanzarSiError(errGasto, 'Error creando gasto vinculado')
  }
}

export async function guardarGastoAnual(
  db: SupabaseClient,
  userId: string,
  id: string | null,
  datos: GastoAnualDatos,
  plan: readonly CuotaPlanAnual[],
): Promise<void> {
  if (id) {
    const { error } = await db
      .from('gastos_anuales')
      .update({ ...datos, updated_at: new Date().toISOString() })
      .eq('id', id)
    lanzarSiError(error, 'Error al guardar')
    await regenerarPlanYGastos(db, userId, id, plan, datos.nombre)
    return
  }

  const { data, error } = await db
    .from('gastos_anuales')
    .insert({ user_id: userId, ...datos })
    .select()
    .single()
  lanzarSiError(error, 'Error al crear')
  const creado = data as GastoAnual
  await regenerarPlanYGastos(db, userId, creado.id, plan, datos.nombre)
}

export async function eliminarGastoAnual(db: SupabaseClient, id: string): Promise<void> {
  // La FK con ON DELETE CASCADE borra el plan y los gastos vinculados.
  const { error } = await db.from('gastos_anuales').delete().eq('id', id)
  lanzarSiError(error, 'Error al eliminar')
}
