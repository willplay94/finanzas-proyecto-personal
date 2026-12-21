import type { SupabaseClient } from '@supabase/supabase-js'

import { parsearCuotas } from './cuotas.ts'
import {
  planificarBorradoCuotas,
  type ConfigBorrable,
  type GastoBorrable,
  type PlanBorradoCuotas,
} from './cuotas-borrado.ts'
import {
  decidirConfigCuotas,
  mensajeConfigReutilizada,
  mensajeFijosRepetidos,
  mensajeOtraCompra,
  mismaCuota,
  type ConfigExistente,
  type MotivoFalloConfig,
  type RepetidoFijo,
} from './fijos.ts'
import {
  periodoParaGasto,
  periodoParaIngreso,
  type GastoDatos,
  type IngresoDatos,
} from './movimientos.ts'
import { motivoBloqueoNuevoMes } from './nuevo-mes.ts'
import { nombreMes } from './periodo.ts'
import { asegurarPeriodoExiste, mensajeCuotasPendientes } from './periodos-servicio.ts'
import type { GastoMes, IngresoMes } from './resumen.ts'
import type { Periodo, Tarjeta } from './tipos.ts'

// CRUD de gastos e ingresos del mes, fiel a crearGasto/actualizarGasto y
// crearIngreso/actualizarIngreso: calculan el periodo (con el corte de
// la tarjeta), aseguran que el periodo exista y al crear un gasto con
// cuotas también lo registran en config_gastos_fijos.

function lanzarSiError(error: { message: string } | null, contexto: string): void {
  if (error) throw new Error(`${contexto}: ${error.message}`)
}

export interface ContextoMovimientos {
  userId: string
  periodos: Periodo[]
  tarjetas: Tarjeta[]
  /** Mes de esta sesión que quedó a medias: mientras exista no se crea otro mes. */
  mesIncompleto?: { anio: number; mes: number } | null
}

/** Mes que se creó pero quedó a medias (falló algún bloque de fijos o anuales). */
export interface MesIncompleto {
  anio: number
  mes: number
  errores: string[]
}

export type ConfirmarCrearMes = (anio: number, mes: number) => boolean | Promise<boolean>

/**
 * Error al guardar DESPUÉS de haber creado el mes: conserva los avisos (fijos
 * repetidos) y el estado del mes, que de otro modo se perderían con el fallo.
 */
export class ErrorGuardado extends Error {
  avisos: string[]
  mesIncompleto: MesIncompleto | null

  constructor(mensaje: string, avisos: string[], mesIncompleto: MesIncompleto | null) {
    super(mensaje)
    this.name = 'ErrorGuardado'
    this.avisos = avisos
    this.mesIncompleto = mesIncompleto
  }
}

type PeriodoListo =
  | { cancelado: true }
  | { cancelado: false; avisos: string[]; mesIncompleto: MesIncompleto | null }

// Único camino para crear un período desde un movimiento: si el mes no existe pregunta
// SIEMPRE (callback asíncrono) y, si el usuario cancela, no se crea nada.
async function prepararPeriodo(
  db: SupabaseClient,
  ctx: ContextoMovimientos,
  anio: number,
  mes: number,
  confirmarCrearMes: ConfirmarCrearMes,
): Promise<PeriodoListo> {
  const existe = ctx.periodos.some((p) => p.anio === anio && p.mes === mes)
  // Mismo bloqueo que «Crear mes»: con un mes a medias no se crea otro, ni se guarda nada.
  const bloqueo = existe ? null : motivoBloqueoNuevoMes(ctx.mesIncompleto ?? null, nombreMes, true)
  if (bloqueo) throw new Error(bloqueo)
  if (!existe && !(await confirmarCrearMes(anio, mes))) return { cancelado: true }
  const periodo = await asegurarPeriodoExiste(db, ctx.periodos, ctx.userId, anio, mes)
  return {
    cancelado: false,
    avisos: avisosDePeriodo(periodo.repetidos, periodo.pendientes),
    mesIncompleto: periodo.errores.length > 0 ? { anio, mes, errores: periodo.errores } : null,
  }
}

// Si falla lo que sigue a la creación del mes, los avisos del mes viajan en el error.
async function conPeriodo<T>(listo: Extract<PeriodoListo, { cancelado: false }>, accion: () => Promise<T>): Promise<T> {
  try {
    return await accion()
  } catch (err) {
    if (listo.avisos.length === 0 && !listo.mesIncompleto) throw err
    throw new ErrorGuardado(err instanceof Error ? err.message : String(err), listo.avisos, listo.mesIncompleto)
  }
}

export type ResultadoCrearGasto =
  | { estado: 'cancelado' }
  | {
      estado: 'creado'
      gasto: GastoMes
      /** Motivo por el que no se registró la compra en cuotas en los gastos fijos; null si todo salió bien. */
      avisoConfig: MotivoFalloConfig | null
      /** Avisos informativos para el usuario (otra compra con el mismo nombre, fijos repetidos…). */
      avisos: string[]
      mesIncompleto: MesIncompleto | null
    }

export async function crearGasto(
  db: SupabaseClient,
  ctx: ContextoMovimientos,
  datos: GastoDatos,
  confirmarCrearMes: ConfirmarCrearMes,
): Promise<ResultadoCrearGasto> {
  const esTarjeta = !!datos.gastos_con_tarjeta
  const { mes_periodo, anio_periodo } = periodoParaGasto(datos, ctx.tarjetas)

  const listo = await prepararPeriodo(db, ctx, anio_periodo, mes_periodo, confirmarCrearMes)
  if (listo.cancelado) return { estado: 'cancelado' }

  return conPeriodo(listo, async () => {
    const { data, error } = await db
      .from('gastos')
      .insert({
        user_id: ctx.userId,
        nombre: datos.nombre,
        monto: Number(datos.monto),
        tipo_de_gasto: datos.tipo_de_gasto,
        gasto_fijo_variable: datos.gasto_fijo_variable,
        gastos_con_tarjeta: esTarjeta ? datos.gastos_con_tarjeta : null,
        cuotas: datos.cuotas || null,
        prioridad: datos.prioridad,
        recaudado_pagado: false,
        fecha_gasto: datos.fecha_gasto,
        mes_periodo,
        anio_periodo,
      })
      .select()
    lanzarSiError(error, 'Error al crear gasto')
    const gasto = (data?.[0] ?? null) as GastoMes | null
    if (!gasto) throw new Error('Error al crear gasto')

    // Con cuotas también queda en config para la duplicación mensual; un
    // fallo acá no deshace el gasto, solo se avisa (como el legacy). Solo se
    // reutiliza una config existente si es inequívocamente la misma compra.
    const avisos = [...listo.avisos]
    let avisoConfig: MotivoFalloConfig | null = null
    if (datos.cuotas && parsearCuotas(datos.cuotas)) {
      const r = await registrarConfigCuotas(db, ctx.userId, datos, esTarjeta, { gastoId: gasto.id })
      avisoConfig = r.error
      avisos.push(...r.avisos)
    }

    return { estado: 'creado' as const, gasto, avisoConfig, avisos, mesIncompleto: listo.mesIncompleto }
  })
}

function avisosDePeriodo(repetidos: readonly RepetidoFijo[], pendientes: readonly string[]): string[] {
  const avisos = repetidos.map(mensajeFijosRepetidos)
  if (pendientes.length > 0) avisos.push(`Mes creado, pero ${mensajeCuotasPendientes(pendientes)}.`)
  return avisos
}

// `error` es true si hubo un fallo (aviso, no excepción). `avisos` informa de lo que el
// usuario debe leer: que se reutilizó una configuración, o que ya había otra con ese
// nombre y se creó una segunda. Decide con decidirConfigCuotas() (pura y probada) tras
// contar los OTROS gastos del usuario, en cualquier período, con ese nombre y cuota.
async function registrarConfigCuotas(
  db: SupabaseClient,
  userId: string,
  datos: GastoDatos,
  esTarjeta: boolean,
  gasto: { gastoId: string },
): Promise<{ error: MotivoFalloConfig | null; avisos: string[] }> {
  const campos = {
    nombre: datos.nombre,
    monto: Number(datos.monto),
    tipo_de_gasto: datos.tipo_de_gasto,
    gastos_con_tarjeta: esTarjeta ? datos.gastos_con_tarjeta : null,
    cuotas: datos.cuotas,
    prioridad: datos.prioridad,
  }
  const { data, error: errLectura } = await db
    .from('config_gastos_fijos')
    .select('id, nombre, cuotas, monto, tipo_de_gasto, gastos_con_tarjeta')
    .eq('user_id', userId)
    .eq('nombre', datos.nombre)
  // Si no se puede comprobar, no se arriesga una segunda config: se avisa.
  if (errLectura) return { error: 'fallo_lectura', avisos: [] }
  const { data: delNombre, error: errGastos } = await db
    .from('gastos')
    .select('id, cuotas')
    .eq('user_id', userId)
    .eq('nombre', datos.nombre)
  if (errGastos) return { error: 'fallo_lectura', avisos: [] }
  const otros = ((delNombre ?? []) as Array<{ id: string; cuotas: string | null }>).filter(
    (f) => f.id !== gasto.gastoId && mismaCuota(f.cuotas, datos.cuotas),
  ).length
  const decision = decidirConfigCuotas((data ?? []) as ConfigExistente[], campos, otros)
  if (decision.accion === 'actualizar') {
    const { error } = await db
      .from('config_gastos_fijos')
      .update({ ...campos, updated_at: new Date().toISOString() })
      .eq('id', decision.id)
    return { error: error ? 'fallo_update' : null, avisos: error ? [] : [mensajeConfigReutilizada(datos.nombre)] }
  }
  const { error } = await db.from('config_gastos_fijos').insert({ user_id: userId, ...campos })
  // «Se registraron las dos por separado» solo es cierto si el insert salió bien.
  return { error: error ? 'fallo_insert' : null, avisos: !error && decision.otra ? [mensajeOtraCompra(decision.otra)] : [] }
}

export type ResultadoActualizar =
  | { estado: 'cancelado' }
  | { estado: 'actualizado'; avisos: string[]; mesIncompleto: MesIncompleto | null }

export async function actualizarGasto(
  db: SupabaseClient,
  ctx: ContextoMovimientos,
  id: string,
  datos: GastoDatos,
  confirmarCrearMes: ConfirmarCrearMes,
): Promise<ResultadoActualizar> {
  const esTarjeta = !!datos.gastos_con_tarjeta
  const { mes_periodo, anio_periodo } = periodoParaGasto(datos, ctx.tarjetas)
  const listo = await prepararPeriodo(db, ctx, anio_periodo, mes_periodo, confirmarCrearMes)
  if (listo.cancelado) return { estado: 'cancelado' }

  return conPeriodo(listo, async () => {
    const { error } = await db
      .from('gastos')
      .update({
        nombre: datos.nombre,
        monto: Number(datos.monto),
        tipo_de_gasto: datos.tipo_de_gasto,
        gasto_fijo_variable: datos.gasto_fijo_variable,
        gastos_con_tarjeta: esTarjeta ? datos.gastos_con_tarjeta : null,
        cuotas: datos.cuotas || null,
        prioridad: datos.prioridad,
        fecha_gasto: datos.fecha_gasto,
        mes_periodo,
        anio_periodo,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
    lanzarSiError(error, 'Error al actualizar gasto')
    return { estado: 'actualizado' as const, avisos: listo.avisos, mesIncompleto: listo.mesIncompleto }
  })
}

export async function eliminarGasto(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from('gastos').delete().eq('id', id)
  lanzarSiError(error, 'Error al eliminar gasto')
}

// Consulta previa para «esta y las siguientes»: lee los gastos del mismo nombre y las
// configs con ese nombre (siempre del usuario) y devuelve el plan sin borrar nada.
export async function consultarBorradoCuotas(
  db: SupabaseClient,
  userId: string,
  gasto: GastoBorrable,
): Promise<PlanBorradoCuotas> {
  const { data: filas, error: errGastos } = await db
    .from('gastos')
    .select('id, nombre, cuotas, anio_periodo, mes_periodo, gasto_anual_id')
    .eq('user_id', userId)
    .eq('nombre', gasto.nombre)
  lanzarSiError(errGastos, 'Error al consultar las cuotas siguientes')
  const { data: configs, error: errConfigs } = await db
    .from('config_gastos_fijos')
    .select('id, nombre, cuotas')
    .eq('user_id', userId)
    .eq('nombre', gasto.nombre)
  lanzarSiError(errConfigs, 'Error al consultar la configuración de fijos')
  return planificarBorradoCuotas(
    gasto,
    (filas ?? []) as GastoBorrable[],
    (configs ?? []) as ConfigBorrable[],
    'esta_y_siguientes',
  )
}

function mismosIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|')
}

export interface ResultadoBorradoCuotas {
  gastosBorrados: number
  configsBorradas: number
}

// «Esta y las siguientes». Orden: primero la configuración (para que nada vuelva a
// generarse), luego las cuotas posteriores y por último el gasto elegido. Si un paso
// falla se informa de lo que sí se alcanzó a borrar; solo se devuelve éxito si todo
// terminó sin error.
export async function eliminarGastoYSiguientes(
  db: SupabaseClient,
  userId: string,
  gasto: GastoBorrable,
  /** Plan que se mostró al usuario y que este confirmó: es lo único que se ejecuta. */
  planConfirmado: Pick<PlanBorradoCuotas, 'gastoIds' | 'configIds'>,
): Promise<ResultadoBorradoCuotas> {
  const plan = await consultarBorradoCuotas(db, userId, gasto)
  if (plan.ambiguo) {
    throw new Error(
      `Hay varias compras iguales llamadas «${gasto.nombre}»; por seguridad solo puedo borrar esta cuota. No se borró nada.`,
    )
  }
  if (!mismosIds(plan.gastoIds, planConfirmado.gastoIds) || !mismosIds(plan.configIds, planConfirmado.configIds)) {
    throw new Error(
      'Los datos de esta compra cambiaron desde que abriste el diálogo (quizá en otra pestaña), así que no se borró nada. Hay que volver a abrir el diálogo para revisar lo que se borrará.',
    )
  }
  const hecho: string[] = []
  const falla = (contexto: string, mensaje: string): Error =>
    new Error(
      `${contexto}: ${mensaje}. ${
        hecho.length > 0 ? `Ya se borró: ${hecho.join('; ')}.` : 'Todavía no se había borrado nada.'
      }`,
    )

  // Borra y comprueba que se borraron todas las filas pedidas: si RLS o un filtro
  // dejaran filas sin borrar, no se anuncia éxito.
  async function borrar(
    tabla: 'config_gastos_fijos' | 'gastos',
    ids: string[],
    contexto: string,
    descripcion: string,
  ): Promise<void> {
    const { data, error } = await db
      .from(tabla)
      .delete()
      .eq('user_id', userId)
      .in('id', ids)
      .select('id')
    if (error) throw falla(contexto, error.message)
    const borradas = (data ?? []).length
    if (borradas !== ids.length) {
      // Puede que otra pestaña ya las hubiera borrado: solo es fallo (p. ej. RLS)
      // si alguna de las filas pedidas sigue existiendo.
      const { data: restantes, error: errRevision } = await db
        .from(tabla)
        .select('id')
        .eq('user_id', userId)
        .in('id', ids)
      if (errRevision) throw falla(contexto, errRevision.message)
      if ((restantes ?? []).length > 0) {
        throw falla(contexto, `solo se borraron ${borradas} de ${ids.length} filas`)
      }
    }
    hecho.push(descripcion)
  }

  if (plan.configIds.length > 0) {
    await borrar(
      'config_gastos_fijos',
      plan.configIds,
      'Error al borrar la configuración de fijos',
      `${plan.configIds.length} configuración(es) de fijos`,
    )
  }
  const posteriores = plan.gastoIds.filter((id) => id !== gasto.id)
  if (posteriores.length > 0) {
    await borrar('gastos', posteriores, 'Error al borrar las cuotas siguientes', `${posteriores.length} cuota(s) posterior(es)`)
  }
  await borrar('gastos', [gasto.id], 'Error al borrar el gasto', 'el gasto elegido')
  return { gastosBorrados: plan.gastoIds.length, configsBorradas: plan.configIds.length }
}

export async function alternarPagadoGasto(
  db: SupabaseClient,
  id: string,
  estado: boolean,
): Promise<void> {
  const { error } = await db
    .from('gastos')
    .update({ recaudado_pagado: estado, updated_at: new Date().toISOString() })
    .eq('id', id)
  lanzarSiError(error, 'Error al cambiar el estado del gasto')
}

export type ResultadoCrearIngreso =
  | { estado: 'cancelado' }
  | { estado: 'creado'; ingreso: IngresoMes; avisos: string[]; mesIncompleto: MesIncompleto | null }

export async function crearIngreso(
  db: SupabaseClient,
  ctx: ContextoMovimientos,
  datos: IngresoDatos,
  confirmarCrearMes: ConfirmarCrearMes,
): Promise<ResultadoCrearIngreso> {
  const { mes_periodo, anio_periodo } = periodoParaIngreso(datos.fecha_ingreso)
  const listo = await prepararPeriodo(db, ctx, anio_periodo, mes_periodo, confirmarCrearMes)
  if (listo.cancelado) return { estado: 'cancelado' }

  return conPeriodo(listo, async () => {
    const { data, error } = await db
      .from('ingresos')
      .insert({
        user_id: ctx.userId,
        nombre: datos.nombre,
        monto: Number(datos.monto),
        tipo_de_ingreso: datos.tipo_de_ingreso,
        ingreso_fijo_variable: datos.ingreso_fijo_variable,
        recaudado_pagado: false,
        fecha_ingreso: datos.fecha_ingreso,
        mes_periodo,
        anio_periodo,
      })
      .select()
    lanzarSiError(error, 'Error al crear ingreso')
    const ingreso = (data?.[0] ?? null) as IngresoMes | null
    if (!ingreso) throw new Error('Error al crear ingreso')
    return { estado: 'creado' as const, ingreso, avisos: listo.avisos, mesIncompleto: listo.mesIncompleto }
  })
}

export async function actualizarIngreso(
  db: SupabaseClient,
  ctx: ContextoMovimientos,
  id: string,
  datos: IngresoDatos,
  confirmarCrearMes: ConfirmarCrearMes,
): Promise<ResultadoActualizar> {
  const { mes_periodo, anio_periodo } = periodoParaIngreso(datos.fecha_ingreso)
  const listo = await prepararPeriodo(db, ctx, anio_periodo, mes_periodo, confirmarCrearMes)
  if (listo.cancelado) return { estado: 'cancelado' }

  return conPeriodo(listo, async () => {
    const { error } = await db
      .from('ingresos')
      .update({
        nombre: datos.nombre,
        monto: Number(datos.monto),
        tipo_de_ingreso: datos.tipo_de_ingreso,
        ingreso_fijo_variable: datos.ingreso_fijo_variable,
        fecha_ingreso: datos.fecha_ingreso,
        mes_periodo,
        anio_periodo,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
    lanzarSiError(error, 'Error al actualizar ingreso')
    return { estado: 'actualizado' as const, avisos: listo.avisos, mesIncompleto: listo.mesIncompleto }
  })
}

export async function eliminarIngreso(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from('ingresos').delete().eq('id', id)
  lanzarSiError(error, 'Error al eliminar ingreso')
}

export async function alternarRecibidoIngreso(
  db: SupabaseClient,
  id: string,
  estado: boolean,
): Promise<void> {
  const { error } = await db
    .from('ingresos')
    .update({ recaudado_pagado: estado, updated_at: new Date().toISOString() })
    .eq('id', id)
  lanzarSiError(error, 'Error al cambiar el estado del ingreso')
}
