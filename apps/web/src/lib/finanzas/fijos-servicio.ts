import type { SupabaseClient } from '@supabase/supabase-js'

import { planesAnualesPendientes } from './fijos.ts'
import type {
  Categoria,
  GastoFijoConfig,
  GastoFijoDatos,
  IngresoFijoConfig,
  IngresoFijoDatos,
  PlanAnualPendiente,
  Tarjeta,
} from './tipos.ts'

// Datos de la pantalla Elementos fijos: mismas tablas, filtros user_id
// y orden por nombre que js/fijos-page.js, comprobando cada `error`.

function lanzarSiError(error: { message: string } | null, contexto: string): void {
  if (error) throw new Error(`${contexto}: ${error.message}`)
}

export async function cargarGastosFijos(
  db: SupabaseClient,
  userId: string,
): Promise<GastoFijoConfig[]> {
  const { data, error } = await db
    .from('config_gastos_fijos')
    .select('*')
    .eq('user_id', userId)
    .order('nombre')
  lanzarSiError(error, 'Error cargando gastos fijos')
  return (data ?? []) as GastoFijoConfig[]
}

export async function cargarIngresosFijos(
  db: SupabaseClient,
  userId: string,
): Promise<IngresoFijoConfig[]> {
  const { data, error } = await db
    .from('config_ingresos_fijos')
    .select('*')
    .eq('user_id', userId)
    .order('nombre')
  lanzarSiError(error, 'Error cargando ingresos fijos')
  return (data ?? []) as IngresoFijoConfig[]
}

async function cargarActivasPorNombre(
  db: SupabaseClient,
  tabla: 'categorias_gasto' | 'categorias_ingreso' | 'tarjetas',
  userId: string,
): Promise<Array<Record<string, unknown>>> {
  const { data, error } = await db
    .from(tabla)
    .select('*')
    .eq('user_id', userId)
    .eq('activa', true)
    .order('nombre')
  lanzarSiError(error, `Error cargando ${tabla}`)
  return (data ?? []) as Array<Record<string, unknown>>
}

export async function cargarCategoriasGasto(
  db: SupabaseClient,
  userId: string,
): Promise<Categoria[]> {
  return (await cargarActivasPorNombre(db, 'categorias_gasto', userId)) as unknown as Categoria[]
}

export async function cargarCategoriasIngreso(
  db: SupabaseClient,
  userId: string,
): Promise<Categoria[]> {
  return (await cargarActivasPorNombre(db, 'categorias_ingreso', userId)) as unknown as Categoria[]
}

export async function cargarTarjetas(db: SupabaseClient, userId: string): Promise<Tarjeta[]> {
  return (await cargarActivasPorNombre(db, 'tarjetas', userId)) as unknown as Tarjeta[]
}

export async function guardarGastoFijo(
  db: SupabaseClient,
  userId: string,
  id: string | null,
  datos: GastoFijoDatos,
): Promise<void> {
  const { error } = id
    ? await db
        .from('config_gastos_fijos')
        .update({ ...datos, updated_at: new Date().toISOString() })
        .eq('id', id)
    : await db.from('config_gastos_fijos').insert({ user_id: userId, ...datos })
  lanzarSiError(error, id ? 'Error al actualizar gasto fijo' : 'Error al crear gasto fijo')
}

export async function eliminarGastoFijo(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from('config_gastos_fijos').delete().eq('id', id)
  lanzarSiError(error, 'Error al eliminar gasto fijo')
}

export async function guardarIngresoFijo(
  db: SupabaseClient,
  userId: string,
  id: string | null,
  datos: IngresoFijoDatos,
): Promise<void> {
  const { error } = id
    ? await db
        .from('config_ingresos_fijos')
        .update({ ...datos, updated_at: new Date().toISOString() })
        .eq('id', id)
    : await db.from('config_ingresos_fijos').insert({ user_id: userId, ...datos })
  lanzarSiError(error, id ? 'Error al actualizar ingreso fijo' : 'Error al crear ingreso fijo')
}

export async function eliminarIngresoFijo(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from('config_ingresos_fijos').delete().eq('id', id)
  lanzarSiError(error, 'Error al eliminar ingreso fijo')
}

export async function cargarPlanesPendientes(
  db: SupabaseClient,
  userId: string,
): Promise<PlanAnualPendiente[]> {
  const [planesRes, gastosRes] = await Promise.all([
    db
      .from('gastos_anuales_plan')
      .select('id, mes_periodo, anio_periodo, monto, gasto_anual_id, gastos_anuales!inner(id, nombre, user_id)')
      .eq('gastos_anuales.user_id', userId)
      .order('anio_periodo', { ascending: true })
      .order('mes_periodo', { ascending: true }),
    db
      .from('gastos')
      .select('gasto_anual_id, mes_periodo, anio_periodo')
      .eq('user_id', userId)
      .not('gasto_anual_id', 'is', null),
  ])
  lanzarSiError(planesRes.error, 'Error cargando planes pendientes')
  lanzarSiError(gastosRes.error, 'Error cargando planes pendientes')

  const filas = (planesRes.data ?? []) as unknown as Array<{
    id: string
    mes_periodo: number
    anio_periodo: number
    monto: number
    gasto_anual_id: string
    gastos_anuales: { nombre: string } | Array<{ nombre: string }>
  }>
  const planes: PlanAnualPendiente[] = filas.map((f) => ({
    id: f.id,
    gasto_anual_id: f.gasto_anual_id,
    nombre:
      (Array.isArray(f.gastos_anuales) ? f.gastos_anuales[0] : f.gastos_anuales)?.nombre ?? '',
    monto: f.monto,
    mes_periodo: f.mes_periodo,
    anio_periodo: f.anio_periodo,
  }))

  const materializados = (gastosRes.data ?? []) as Array<{
    gasto_anual_id: string
    anio_periodo: number
    mes_periodo: number
  }>
  return planesAnualesPendientes(planes, materializados)
}
