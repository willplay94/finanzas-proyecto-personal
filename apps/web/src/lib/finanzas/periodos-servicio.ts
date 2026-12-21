import type { SupabaseClient } from '@supabase/supabase-js'

import {
  cuotasPorNombre,
  planificarDuplicacionGastosFijos,
  planificarDuplicacionIngresosFijos,
  planificarMaterializacionAnuales,
  type ContextoMes,
  type RepetidoFijo,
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

async function cuotasPorNombreEnMes(
  db: SupabaseClient,
  ctx: ContextoMes,
): Promise<Map<string, Array<string | null>>> {
  const { data, error } = await db
    .from('gastos')
    .select('nombre, cuotas')
    .eq('user_id', ctx.userId)
    .eq('anio_periodo', ctx.anio)
    .eq('mes_periodo', ctx.mes)
  lanzarSiError(error, 'Error leyendo gastos del mes')
  return cuotasPorNombre((data ?? []) as Array<{ nombre: string; cuotas: string | null }>)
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

export interface ResultadoDuplicacion {
  /** Gastos fijos con configuraciones idénticas repetidas (ver el plan). */
  repetidos: RepetidoFijo[]
  /** Configuraciones atrasadas que no se pudieron poner al día (ver el plan): el usuario debe corregirlas. */
  pendientes: string[]
  /**
   * Fallos de los bloques (gastos fijos, ingresos fijos, anuales). Cada bloque se
   * intenta aunque otro falle, como el legacy; el mes no debe anunciarse como creado
   * con éxito si esta lista no está vacía.
   */
  errores: string[]
}

function mensajeDe(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

// Bloque de gastos fijos. Si falla la inserción NO se tocan las configuraciones
// (avanzarlas sin gasto perdería una cuota); un fallo al actualizar no impide retirar
// las completadas, que no dependen de lo insertado.
async function duplicarGastosFijos(
  db: SupabaseClient,
  ctx: ContextoMes,
  repetidos: RepetidoFijo[],
  pendientes: string[],
  errores: string[],
): Promise<void> {
  const { data: gastosFijos, error: errGastos } = await db
    .from('config_gastos_fijos')
    .select('*')
    .eq('user_id', ctx.userId)
    .order('id', { ascending: true })
  lanzarSiError(errGastos, 'Error obteniendo config gastos fijos')
  if (!gastosFijos || gastosFijos.length === 0) return

  // La consulta no garantiza orden: se fija por id para que el resultado
  // sea determinista (config_gastos_fijos no tiene una columna de orden fiable).
  const ordenadas = (gastosFijos as GastoFijoConfig[])
    .slice()
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const cuotasEnMes = await cuotasPorNombreEnMes(db, ctx)
  const plan = planificarDuplicacionGastosFijos(ordenadas, new Set(cuotasEnMes.keys()), ctx, cuotasEnMes)
  pendientes.push(...plan.pendientes)

  if (plan.aInsertar.length > 0) {
    const { error } = await db.from('gastos').insert(plan.aInsertar)
    // Sin gasto insertado no se avanza ni se retira nada: el reintento rehace el plan.
    lanzarSiError(error, 'Error duplicando gastos fijos')
  }
  // «Se generó una cuota por cada uno» solo es cierto tras un insert correcto.
  repetidos.push(...plan.repetidos)
  // Las configuraciones que avanzan juntas (idénticas) se escriben con UNA sola
  // llamada por valor de cuota nuevo: no pueden quedar desparejadas.
  const porCuota = new Map<string, string[]>()
  for (const r of plan.aActualizarCuota) {
    const ids = porCuota.get(r.cuotas)
    if (ids) ids.push(r.id)
    else porCuota.set(r.cuotas, [r.id])
  }
  for (const [cuotas, ids] of porCuota) {
    const { error } = await db
      .from('config_gastos_fijos')
      .update({ cuotas, updated_at: new Date().toISOString() })
      .in('id', ids)
    if (error) errores.push(`Error actualizando cuota en config: ${error.message}`)
  }
  if (plan.aEliminarIds.length > 0) {
    const { error } = await db.from('config_gastos_fijos').delete().in('id', plan.aEliminarIds)
    if (error) errores.push(`Error eliminando gasto fijo completado: ${error.message}`)
  }
}

async function duplicarIngresosFijos(db: SupabaseClient, ctx: ContextoMes): Promise<void> {
  const { data: ingresosFijos, error: errIngresos } = await db
    .from('config_ingresos_fijos')
    .select('*')
    .eq('user_id', ctx.userId)
  lanzarSiError(errIngresos, 'Error obteniendo config ingresos fijos')
  if (!ingresosFijos || ingresosFijos.length === 0) return

  const enMes = await nombresEnMes(db, 'ingresos', ctx)
  const nuevos = planificarDuplicacionIngresosFijos(ingresosFijos as IngresoFijoConfig[], enMes, ctx)
  if (nuevos.length > 0) {
    const { error } = await db.from('ingresos').insert(nuevos)
    lanzarSiError(error, 'Error duplicando ingresos fijos')
  }
}

// Duplica los fijos y materializa los anuales de un mes. Cada bloque se intenta
// aunque otro falle (como el legacy) y todos los errores se devuelven al final.
// Es SEGURA de repetir sobre el mismo mes: los gastos e ingresos se omiten por
// nombre, los anuales por gasto_anual_id, y la config solo se pone al día cuando es
// inequívoca; repetirla no duplica ni salta cuotas.
export async function duplicarFijosAlNuevoMes(
  db: SupabaseClient,
  userId: string,
  anio: number,
  mes: number,
): Promise<ResultadoDuplicacion> {
  const ctx: ContextoMes = { userId, anio, mes }
  const repetidos: RepetidoFijo[] = []
  const pendientes: string[] = []
  const errores: string[] = []

  const intentar = async (bloque: () => Promise<void>): Promise<void> => {
    try {
      await bloque()
    } catch (err) {
      errores.push(mensajeDe(err))
    }
  }
  await intentar(() => duplicarGastosFijos(db, ctx, repetidos, pendientes, errores))
  await intentar(() => duplicarIngresosFijos(db, ctx))
  await intentar(() => materializarPlanesPendientes(db, ctx))
  return { repetidos, pendientes, errores }
}

/**
 * Vuelve a ejecutar la duplicación sobre un mes cuya creación devolvió errores. Solo
 * debe ofrecerse en ese estado (el mes de la sesión que falló): sobre un mes antiguo
 * recrearía gastos que el usuario borró a propósito.
 */
export async function completarMes(
  db: SupabaseClient,
  userId: string,
  anio: number,
  mes: number,
): Promise<ResultadoDuplicacion> {
  return duplicarFijosAlNuevoMes(db, userId, anio, mes)
}

export function mensajeMesIncompleto(nombreMes: string, anio: number, errores: readonly string[]): string {
  return `El mes ${nombreMes} ${anio} se creó, pero falló: ${errores.join(' · ')}`
}

// Aviso persistente de un mes creado a medias. Dice dónde está «Completar el mes» y no
// promete esa vía más allá de la sesión: al recargar la página se pierde.
export function avisoMesIncompleto(nombreMes: string, anio: number, errores: readonly string[]): string {
  return `${mensajeMesIncompleto(nombreMes, anio, errores)}. Abre «+ Nuevo mes». Pulsa «Completar el mes» ahora, antes de recargar la página; si ya recargaste, revisa a mano tus gastos fijos, ingresos fijos y anuales de ese mes.`
}

/** Fragmento común de los avisos de cuotas atrasadas (lo antepone «Mes completado/creado, pero »). */
export function mensajeCuotasPendientes(nombres: readonly string[]): string {
  return `revisa en Gastos fijos la cuota de: ${nombres.join(', ')}; si no la corriges, el próximo mes puede repetirse`
}

/** Aviso persistente tras «Dejar así, lo reviso a mano». */
export function avisoMesDejadoIncompleto(nombreMes: string, anio: number): string {
  return `${nombreMes} ${anio} quedó incompleto: revisa a mano tus gastos fijos, ingresos fijos y anuales de ese mes.`
}

export interface ResultadoPeriodo {
  /** true si el período ya existía y no se hizo nada. */
  yaExistia: boolean
  /** Gastos fijos con configuraciones idénticas repetidas al crear el mes. */
  repetidos: RepetidoFijo[]
  /** Configuraciones atrasadas que no se pudieron poner al día (ver ResultadoDuplicacion). */
  pendientes: string[]
  /** Fallos al duplicar fijos o materializar anuales (el período sí quedó creado). */
  errores: string[]
}

// Si el periodo no existe, lo crea, duplica los fijos y materializa los
// anuales del mes (flujo completo del legacy). Si falla la creación del período
// lanza; si fallan los bloques de fijos/anuales NO lanza: devuelve `errores`.
export async function asegurarPeriodoExiste(
  db: SupabaseClient,
  periodos: readonly Periodo[],
  userId: string,
  anio: number,
  mes: number,
): Promise<ResultadoPeriodo> {
  if (periodos.some((p) => p.anio === anio && p.mes === mes)) return { yaExistia: true, repetidos: [], pendientes: [], errores: [] }

  const { error } = await db.from('periodos').insert({ user_id: userId, anio, mes })
  lanzarSiError(error, 'Error creando el período')

  const { repetidos, pendientes, errores } = await duplicarFijosAlNuevoMes(db, userId, anio, mes)
  return { yaExistia: false, repetidos, pendientes, errores }
}
