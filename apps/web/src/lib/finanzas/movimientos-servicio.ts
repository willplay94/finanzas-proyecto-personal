import type { SupabaseClient } from '@supabase/supabase-js'

import { parsearCuotas } from './cuotas.ts'
import {
  periodoParaGasto,
  periodoParaIngreso,
  type GastoDatos,
  type IngresoDatos,
} from './movimientos.ts'
import { asegurarPeriodoExiste } from './periodos-servicio.ts'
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
}

export type ResultadoCrearGasto =
  | { estado: 'cancelado' }
  | { estado: 'creado'; gasto: GastoMes; avisoConfig: boolean }

export async function crearGasto(
  db: SupabaseClient,
  ctx: ContextoMovimientos,
  datos: GastoDatos,
  confirmarCrearMes: (anio: number, mes: number) => boolean,
): Promise<ResultadoCrearGasto> {
  const esTarjeta = !!datos.gastos_con_tarjeta
  const { mes_periodo, anio_periodo } = periodoParaGasto(datos, ctx.tarjetas)

  if (esTarjeta) {
    const existe = ctx.periodos.some((p) => p.anio === anio_periodo && p.mes === mes_periodo)
    if (!existe && !confirmarCrearMes(anio_periodo, mes_periodo)) {
      return { estado: 'cancelado' }
    }
  }

  await asegurarPeriodoExiste(db, ctx.periodos, ctx.userId, anio_periodo, mes_periodo)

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
  // fallo acá no deshace el gasto, solo se avisa (como el legacy).
  let avisoConfig = false
  if (datos.cuotas && parsearCuotas(datos.cuotas)) {
    const { error: errConfig } = await db.from('config_gastos_fijos').insert({
      user_id: ctx.userId,
      nombre: datos.nombre,
      monto: Number(datos.monto),
      tipo_de_gasto: datos.tipo_de_gasto,
      gastos_con_tarjeta: esTarjeta ? datos.gastos_con_tarjeta : null,
      cuotas: datos.cuotas,
      prioridad: datos.prioridad,
    })
    avisoConfig = !!errConfig
  }

  return { estado: 'creado', gasto, avisoConfig }
}

export async function actualizarGasto(
  db: SupabaseClient,
  ctx: ContextoMovimientos,
  id: string,
  datos: GastoDatos,
): Promise<void> {
  const esTarjeta = !!datos.gastos_con_tarjeta
  const { mes_periodo, anio_periodo } = periodoParaGasto(datos, ctx.tarjetas)
  await asegurarPeriodoExiste(db, ctx.periodos, ctx.userId, anio_periodo, mes_periodo)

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
}

export async function eliminarGasto(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from('gastos').delete().eq('id', id)
  lanzarSiError(error, 'Error al eliminar gasto')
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

export async function crearIngreso(
  db: SupabaseClient,
  ctx: ContextoMovimientos,
  datos: IngresoDatos,
): Promise<IngresoMes> {
  const { mes_periodo, anio_periodo } = periodoParaIngreso(datos.fecha_ingreso)
  await asegurarPeriodoExiste(db, ctx.periodos, ctx.userId, anio_periodo, mes_periodo)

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
  return ingreso
}

export async function actualizarIngreso(
  db: SupabaseClient,
  ctx: ContextoMovimientos,
  id: string,
  datos: IngresoDatos,
): Promise<void> {
  const { mes_periodo, anio_periodo } = periodoParaIngreso(datos.fecha_ingreso)
  await asegurarPeriodoExiste(db, ctx.periodos, ctx.userId, anio_periodo, mes_periodo)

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
