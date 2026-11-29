import { avanzarCuotas, parsearCuotas } from './cuotas.ts'
import { fechaPrimeroDelMes } from './periodo.ts'
import type {
  ActualizacionCuota,
  EntradaPlanAnual,
  GastoFijoConfig,
  GastoFijoDatos,
  GastoInsert,
  IngresoFijoConfig,
  IngresoFijoDatos,
  IngresoInsert,
  PlanAnualPendiente,
} from './tipos.ts'

// Planificadores puros de la creación de un período. Extraen sin tocar
// Supabase las decisiones de duplicarFijosAlNuevoMes() y
// materializarPlanesPendientes() en js/periodos.js (legacy):
// se duplican los fijos, se avanzan las cuotas, se retiran las cuotas
// completadas y se materializan los gastos anuales planificados.

export interface ContextoMes {
  userId: string
  anio: number
  mes: number
}

export interface PlanDuplicacionGastos {
  aInsertar: GastoInsert[]
  aActualizarCuota: ActualizacionCuota[]
  aEliminarIds: string[]
  omitidos: string[]
}

export function planificarDuplicacionGastosFijos(
  configs: readonly GastoFijoConfig[],
  nombresYaEnMes: ReadonlySet<string>,
  ctx: ContextoMes,
): PlanDuplicacionGastos {
  const fechaNueva = fechaPrimeroDelMes(ctx.anio, ctx.mes)
  const plan: PlanDuplicacionGastos = {
    aInsertar: [],
    aActualizarCuota: [],
    aEliminarIds: [],
    omitidos: [],
  }

  for (const g of configs) {
    // Idempotencia del legacy: si el nombre ya existe en el mes, se omite
    // antes de evaluar la cuota (no se elimina la config en ese caso).
    if (nombresYaEnMes.has(g.nombre)) {
      plan.omitidos.push(g.nombre)
      continue
    }

    const cuota = parsearCuotas(g.cuotas)

    if (cuota && cuota.actual >= cuota.total) {
      // Cuota completada: no duplicar y eliminar de config.
      plan.aEliminarIds.push(g.id)
      continue
    }

    const nuevaCuota = avanzarCuotas(g.cuotas)

    plan.aInsertar.push({
      user_id: ctx.userId,
      nombre: g.nombre,
      monto: g.monto,
      tipo_de_gasto: g.tipo_de_gasto,
      gasto_fijo_variable: 'Fijo',
      gastos_con_tarjeta: g.gastos_con_tarjeta,
      cuotas: nuevaCuota,
      prioridad: g.prioridad,
      recaudado_pagado: false,
      fecha_gasto: fechaNueva,
      mes_periodo: ctx.mes,
      anio_periodo: ctx.anio,
    })

    if (cuota && nuevaCuota !== null) {
      plan.aActualizarCuota.push({ id: g.id, cuotas: nuevaCuota })
    }
  }

  return plan
}

export function planificarDuplicacionIngresosFijos(
  configs: readonly IngresoFijoConfig[],
  nombresYaEnMes: ReadonlySet<string>,
  ctx: ContextoMes,
): IngresoInsert[] {
  const fechaNueva = fechaPrimeroDelMes(ctx.anio, ctx.mes)
  return configs
    .filter((i) => !nombresYaEnMes.has(i.nombre))
    .map((i) => ({
      user_id: ctx.userId,
      nombre: i.nombre,
      monto: i.monto,
      tipo_de_ingreso: i.tipo_de_ingreso,
      ingreso_fijo_variable: 'Fijo' as const,
      recaudado_pagado: false as const,
      fecha_ingreso: fechaNueva,
      mes_periodo: ctx.mes,
      anio_periodo: ctx.anio,
    }))
}

// --- Pantalla de fijos: orden, filtros, totales y validaciones del legacy ---

export function categoriasUnicasOrdenadas(valores: ReadonlyArray<string | null>): string[] {
  return [...new Set(valores.filter((v): v is string => !!v))].sort()
}

export function ordenarPorMontoDesc<T extends { monto: number }>(filas: readonly T[]): T[] {
  return [...filas].sort((a, b) => (b.monto || 0) - (a.monto || 0))
}

export function totalMontos(filas: ReadonlyArray<{ monto: number }>): number {
  return filas.reduce((sum, f) => sum + (f.monto || 0), 0)
}

// Validaciones de guardarGastoFijo/guardarIngresoFijo: nombre y monto
// obligatorios; en gastos, formato de cuotas numerico si viene informado.
export function validarGastoFijo(datos: GastoFijoDatos): string | null {
  if (!datos.nombre.trim() || !datos.monto) return 'Completa los campos obligatorios'
  if (datos.cuotas && !parsearCuotas(datos.cuotas)) {
    return 'Formato de cuotas invalido. Usa numero/numero (ej: 1/6)'
  }
  return null
}

export function validarIngresoFijo(datos: IngresoFijoDatos): string | null {
  if (!datos.nombre.trim() || !datos.monto) return 'Completa los campos obligatorios'
  return null
}

// Planes anuales aun no materializados: un plan esta pendiente si no
// existe un gasto vinculado al mismo gasto_anual_id en ese periodo.
export function planesAnualesPendientes(
  planes: readonly PlanAnualPendiente[],
  materializados: ReadonlyArray<{ gasto_anual_id: string; anio_periodo: number; mes_periodo: number }>,
): PlanAnualPendiente[] {
  const claves = new Set(
    materializados.map((g) => `${g.gasto_anual_id}|${g.anio_periodo}|${g.mes_periodo}`),
  )
  return planes.filter((p) => !claves.has(`${p.gasto_anual_id}|${p.anio_periodo}|${p.mes_periodo}`))
}

export function planificarMaterializacionAnuales(
  entradas: readonly EntradaPlanAnual[],
  yaMaterializados: ReadonlySet<string>,
  ctx: ContextoMes,
): GastoInsert[] {
  const fecha = fechaPrimeroDelMes(ctx.anio, ctx.mes)
  return entradas
    .filter((e) => !yaMaterializados.has(e.gasto_anual_id))
    .map((e) => ({
      user_id: ctx.userId,
      nombre: e.nombre,
      monto: e.monto,
      tipo_de_gasto: 'Gasto anual',
      gasto_fijo_variable: 'Fijo' as const,
      prioridad: 'Media',
      recaudado_pagado: false as const,
      fecha_gasto: fecha,
      mes_periodo: ctx.mes,
      anio_periodo: ctx.anio,
      gasto_anual_id: e.gasto_anual_id,
    }))
}
