import type { SupabaseClient } from '@supabase/supabase-js'

import {
  planificarDuplicacionGastosFijos,
  planificarDuplicacionIngresosFijos,
  planificarMaterializacionAnuales,
  type ContextoMes,
} from './fijos.ts'
import type {
  EntradaPlanAnual,
  GastoFijoConfig,
  IngresoFijoConfig,
  Periodo,
} from './tipos.ts'

// Capa de datos de periodos. Ejecuta con Supabase los planes puros de
// fijos.ts, en el mismo orden que js/periodos.js (legacy), y comprueba
// el `error` de cada llamada. RLS sigue siendo la barrera real: las
// consultas filtran ademas por user_id como hacia el legacy.

function lanzarSiError(error: { message: string } | null, contexto: string): void {
  if (error) throw new Error(`${contexto}: ${error.message}`)
}

export async function cargarPeriodos(db: SupabaseClient, userId: string): Promise<Periodo[]> {
  const { data, error } = await db
    .from('periodos')
    .select('*')
    .eq('user_id', userId)
    .order('anio', { ascending: false })
    .order('mes', { ascending: false })
  lanzarSiError(error, 'Error cargando períodos')
  return (data ?? []) as Periodo[]
}

async function nombresEnMes(
  db: SupabaseClient,
  tabla: 'gastos' | 'ingresos',
  ctx: ContextoMes,
): Promise<Set<string>> {
  const { data, error } = await db
    .from(tabla)
    .select('nombre')
    .eq('user_id', ctx.userId)
    .eq('anio_periodo', ctx.anio)
    .eq('mes_periodo', ctx.mes)
  lanzarSiError(error, `Error leyendo ${tabla} del mes`)
  const filas = (data ?? []) as Array<{ nombre: string }>
  return new Set(filas.map((f) => f.nombre))
}

async function materializarPlanesPendientes(db: SupabaseClient, ctx: ContextoMes): Promise<void> {
  const { data, error } = await db
    .from('gastos_anuales_plan')
    .select('id, monto, gasto_anual_id, gastos_anuales!inner(id, nombre, user_id)')
    .eq('anio_periodo', ctx.anio)
    .eq('mes_periodo', ctx.mes)
    .eq('gastos_anuales.user_id', ctx.userId)
  lanzarSiError(error, 'Error obteniendo planes anuales pendientes')

  // El join !inner devuelve el anual como objeto; el tipado sin generar
  // puede verlo como arreglo, asi que se normaliza en tiempo de ejecucion.
  const filas = (data ?? []) as unknown as Array<{
    monto: number
    gasto_anual_id: string
    gastos_anuales: { nombre: string } | Array<{ nombre: string }>
  }>
  if (filas.length === 0) return

  const entradas: EntradaPlanAnual[] = filas.map((f) => ({
    gasto_anual_id: f.gasto_anual_id,
    nombre: (Array.isArray(f.gastos_anuales) ? f.gastos_anuales[0] : f.gastos_anuales)?.nombre ?? '',
    monto: f.monto,
  }))

  const { data: existentes, error: errExistentes } = await db
    .from('gastos')
    .select('gasto_anual_id')
    .eq('user_id', ctx.userId)
    .eq('anio_periodo', ctx.anio)
    .eq('mes_periodo', ctx.mes)
    .in(
      'gasto_anual_id',
      entradas.map((e) => e.gasto_anual_id),
    )
  lanzarSiError(errExistentes, 'Error comprobando gastos anuales materializados')

  const yaMaterializados = new Set(
    ((existentes ?? []) as Array<{ gasto_anual_id: string }>).map((g) => g.gasto_anual_id),
  )
  const nuevos = planificarMaterializacionAnuales(entradas, yaMaterializados, ctx)
  if (nuevos.length === 0) return

  const { error: errInsert } = await db.from('gastos').insert(nuevos)
  lanzarSiError(errInsert, 'Error materializando planes anuales')
}

export async function duplicarFijosAlNuevoMes(
  db: SupabaseClient,
  userId: string,
  anio: number,
  mes: number,
): Promise<void> {
  const ctx: ContextoMes = { userId, anio, mes }

  const { data: gastosFijos, error: errGastos } = await db
    .from('config_gastos_fijos')
    .select('*')
    .eq('user_id', userId)
  lanzarSiError(errGastos, 'Error obteniendo config gastos fijos')

  if (gastosFijos && gastosFijos.length > 0) {
    const enMes = await nombresEnMes(db, 'gastos', ctx)
    const plan = planificarDuplicacionGastosFijos(
      gastosFijos as GastoFijoConfig[],
      enMes,
      ctx,
    )

    if (plan.aInsertar.length > 0) {
      const { error } = await db.from('gastos').insert(plan.aInsertar)
      lanzarSiError(error, 'Error duplicando gastos fijos')
    }
    for (const r of plan.aActualizarCuota) {
      const { error } = await db
        .from('config_gastos_fijos')
        .update({ cuotas: r.cuotas, updated_at: new Date().toISOString() })
        .eq('id', r.id)
      lanzarSiError(error, 'Error actualizando cuota en config')
    }
    for (const id of plan.aEliminarIds) {
      const { error } = await db.from('config_gastos_fijos').delete().eq('id', id)
      lanzarSiError(error, 'Error eliminando gasto fijo completado')
    }
  }

  const { data: ingresosFijos, error: errIngresos } = await db
    .from('config_ingresos_fijos')
    .select('*')
    .eq('user_id', userId)
  lanzarSiError(errIngresos, 'Error obteniendo config ingresos fijos')

  if (ingresosFijos && ingresosFijos.length > 0) {
    const enMes = await nombresEnMes(db, 'ingresos', ctx)
    const nuevos = planificarDuplicacionIngresosFijos(
      ingresosFijos as IngresoFijoConfig[],
      enMes,
      ctx,
    )
    if (nuevos.length > 0) {
      const { error } = await db.from('ingresos').insert(nuevos)
      lanzarSiError(error, 'Error duplicando ingresos fijos')
    }
  }

  await materializarPlanesPendientes(db, ctx)
}

// Devuelve true si el periodo ya existia. Si lo crea, duplica los fijos
// y materializa los anuales del mes (flujo completo del legacy).
export async function asegurarPeriodoExiste(
  db: SupabaseClient,
  periodos: readonly Periodo[],
  userId: string,
  anio: number,
  mes: number,
): Promise<boolean> {
  if (periodos.some((p) => p.anio === anio && p.mes === mes)) return true

  const { error } = await db.from('periodos').insert({ user_id: userId, anio, mes })
  lanzarSiError(error, 'Error creando periodo')

  await duplicarFijosAlNuevoMes(db, userId, anio, mes)
  return false
}
