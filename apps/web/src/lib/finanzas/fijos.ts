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

/** Configuraciones idénticas (misma `claveCompra`) de las que SÍ se generó una cuota cada una. */
export interface RepetidoFijo {
  nombre: string
  cantidad: number
}

export interface PlanDuplicacionGastos {
  aInsertar: GastoInsert[]
  aActualizarCuota: ActualizacionCuota[]
  aEliminarIds: string[]
  omitidos: string[]
  /**
   * La app NUNCA fusiona configuraciones (como el legacy: un duplicado visible es
   * preferible a una deuda perdida): cada una genera su gasto y avanza o se retira por
   * sí misma. Si hay dos o más IDÉNTICAS, se avisa para que el usuario revise si es
   * un duplicado accidental.
   */
  repetidos: RepetidoFijo[]
  /**
   * Nombres de configuraciones omitidas (el gasto del mes ya existía) que quedan
   * ATRASADAS respecto a ese gasto (misma compra, cuota del gasto = cuota de la config + 1)
   * y que no se pueden poner al día sin adivinar (p. ej. dos configs con ese nombre).
   * Si el usuario no las corrige, el mes siguiente repetiría una cuota.
   */
  pendientes: string[]
}

// Gastos del mes por nombre, con TODAS sus cuotas (una entrada por gasto), para
// el reintento idempotente: la puesta al día solo actúa si es inequívoca.
export function cuotasPorNombre(
  filas: ReadonlyArray<{ nombre: string; cuotas: string | null }>,
): Map<string, Array<string | null>> {
  const mapa = new Map<string, Array<string | null>>()
  for (const f of filas) {
    const lista = mapa.get(f.nombre)
    if (lista) lista.push(f.cuotas)
    else mapa.set(f.nombre, [f.cuotas])
  }
  return mapa
}

// Mejora sobre el legacy, solo en reintentos y solo si es inequívoca: si el
// gasto del mes ya existe pero su config se quedó atrás (fallo a medias tras
// insertar), la config se adelanta a la cuota del gasto. Exige: una única
// configuración con ese nombre, un único gasto con ese nombre en el mes, mismo total
// y cuota exactamente siguiente a la de la config. En cualquier otro caso no se toca
// (comportamiento del legacy).
function configAtrasadaRespectoAlMes(config: GastoFijoConfig, gastosDelNombreEnMes: ReadonlyArray<string | null> | undefined): boolean {
  const deConfig = parsearCuotas(config.cuotas)
  if (!deConfig || !gastosDelNombreEnMes) return false
  return gastosDelNombreEnMes.some((c) => {
    const deGasto = parsearCuotas(c)
    return deGasto !== null && deGasto.total === deConfig.total && deGasto.actual === deConfig.actual + 1
  })
}

function cuotaAdelantadaDeConfig(
  config: GastoFijoConfig,
  gastosDelNombreEnMes: ReadonlyArray<string | null> | undefined,
  configsConEseNombre: number,
): string | null {
  if (configsConEseNombre !== 1 || !gastosDelNombreEnMes || gastosDelNombreEnMes.length !== 1) return null
  const cuotaGasto = gastosDelNombreEnMes[0] ?? null
  const deConfig = parsearCuotas(config.cuotas)
  const deGasto = parsearCuotas(cuotaGasto)
  if (!deConfig || !deGasto) return null
  if (deConfig.total !== deGasto.total || deGasto.actual !== deConfig.actual + 1) return null
  return cuotaGasto
}

// Clave de identidad de una compra en config: dos configuraciones con la misma clave
// pueden ser la misma compra repetida o gemelas reales; la app no lo decide (solo avisa).
// Incluye categoría y tarjeta. La prioridad no cuenta: no cambia qué se paga ni cuánto.
function claveCompra(g: {
  nombre: string
  cuotas: string | null | undefined
  monto: number
  tipo_de_gasto: string
  gastos_con_tarjeta?: string | null
}): string {
  return JSON.stringify([
    g.nombre,
    textoCuota(g.cuotas),
    Number(g.monto),
    g.tipo_de_gasto,
    g.gastos_con_tarjeta || null,
  ])
}

function textoCuota(cuotas: string | null | undefined): string | null {
  const c = parsearCuotas(cuotas)
  return c ? `${c.actual}/${c.total}` : null
}

/** true si las dos cuotas son la misma n/N (o ambas no son cuotas). */
export function mismaCuota(a: string | null | undefined, b: string | null | undefined): boolean {
  return textoCuota(a) === textoCuota(b)
}

export function planificarDuplicacionGastosFijos(
  configs: readonly GastoFijoConfig[],
  nombresYaEnMes: ReadonlySet<string>,
  ctx: ContextoMes,
  cuotasEnMes: ReadonlyMap<string, ReadonlyArray<string | null>> = new Map(),
): PlanDuplicacionGastos {
  const fechaNueva = fechaPrimeroDelMes(ctx.anio, ctx.mes)
  const plan: PlanDuplicacionGastos = {
    aInsertar: [],
    aActualizarCuota: [],
    aEliminarIds: [],
    omitidos: [],
    repetidos: [],
    pendientes: [],
  }

  const configsPorNombre = new Map<string, number>()
  const identicas = new Map<string, number>()
  for (const g of configs) {
    configsPorNombre.set(g.nombre, (configsPorNombre.get(g.nombre) ?? 0) + 1)
    const clave = claveCompra(g)
    identicas.set(clave, (identicas.get(clave) ?? 0) + 1)
  }
  const yaAvisados = new Set<string>()

  for (const g of configs) {
    // Idempotencia del legacy: si el nombre ya existe en el mes, se omite
    // antes de evaluar la cuota (no se elimina la config en ese caso).
    if (nombresYaEnMes.has(g.nombre)) {
      plan.omitidos.push(g.nombre)
      const adelantada = cuotaAdelantadaDeConfig(g, cuotasEnMes.get(g.nombre), configsPorNombre.get(g.nombre) ?? 0)
      if (adelantada) plan.aActualizarCuota.push({ id: g.id, cuotas: adelantada })
      else if (configAtrasadaRespectoAlMes(g, cuotasEnMes.get(g.nombre)) && !plan.pendientes.includes(g.nombre)) {
        plan.pendientes.push(g.nombre)
      }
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

    if (cuota && nuevaCuota !== null) plan.aActualizarCuota.push({ id: g.id, cuotas: nuevaCuota })

    const clave = claveCompra(g)
    const cantidad = identicas.get(clave) ?? 1
    if (cantidad > 1 && !yaAvisados.has(clave)) {
      yaAvisados.add(clave)
      plan.repetidos.push({ nombre: g.nombre, cantidad })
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

// Decisión al crear un gasto con cuotas válidas. Una configuración existente se
// REUTILIZA (se actualiza) SOLO si es inequívocamente «lo borré y lo volví a crear»:
// (a) hay exactamente una configuración con ese nombre, (b) coincide en total, cuota
// actual, monto por cuota, tarjeta y categoría (la identidad de `claveCompra`) y (c) no
// existe NINGÚN otro gasto del usuario con ese nombre y esa cuota n/N en ningún período
// (el recién creado no cuenta). En cualquier otro caso se inserta otra, como el legacy,
// y se devuelve `otra` (una configuración con ese nombre que ya existía) para avisar.
export interface OtraCompraMismoNombre {
  nombre: string
  /** Cuotas de la otra configuración tal como están guardadas (null si no tiene). */
  cuotas: string | null
}

export type DecisionConfigCuotas =
  | { accion: 'insertar'; otra: OtraCompraMismoNombre | null }
  | { accion: 'actualizar'; id: string }

export interface ConfigExistente {
  id: string
  nombre: string
  cuotas: string | null
  monto: number
  tipo_de_gasto: string
  gastos_con_tarjeta: string | null
}

export function decidirConfigCuotas(
  existentes: readonly ConfigExistente[],
  gasto: Omit<ConfigExistente, 'id'>,
  /** Otros gastos del usuario (cualquier período, excluido el recién creado) con ese nombre y esa cuota n/N. */
  otrosGastosMismaCuota: number,
): DecisionConfigCuotas {
  const mismas = existentes.filter((c) => c.nombre === gasto.nombre)
  const unica = mismas.length === 1 ? mismas[0]! : null
  if (unica && otrosGastosMismaCuota === 0 && claveCompra(unica) === claveCompra(gasto)) {
    return { accion: 'actualizar', id: unica.id }
  }
  const otra = mismas[0]
  return { accion: 'insertar', otra: otra ? { nombre: gasto.nombre, cuotas: otra.cuotas } : null }
}

export function mensajeOtraCompra(otra: OtraCompraMismoNombre): string {
  const c = parsearCuotas(otra.cuotas)
  if (!c) {
    return `Ya tienes otro gasto fijo «${otra.nombre}». Se registraron los dos por separado; si era el mismo, borra uno desde Gastos fijos.`
  }
  return `Ya tienes otra compra «${otra.nombre}» en cuotas (${c.actual}/${c.total}). Se registraron las dos por separado; si era la misma, borra una desde Gastos fijos.`
}

export function mensajeConfigReutilizada(nombre: string): string {
  return `Ya existía «${nombre}» en tus gastos fijos con la misma cuota; se usó esa configuración en vez de crear otra. Si era una compra distinta, añádela en Gastos fijos.`
}

/** Por qué no quedó registrada la configuración de cuotas de un gasto recién guardado. */
export type MotivoFalloConfig = 'fallo_insert' | 'fallo_update' | 'fallo_lectura'

export function mensajeConfigNoRegistrada(nombre: string, motivo: MotivoFalloConfig = 'fallo_insert'): string {
  if (motivo === 'fallo_update') {
    return `El gasto «${nombre}» se guardó. Ya existía en tus gastos fijos, pero no se pudo actualizar esa configuración: revisa en Gastos fijos que su monto, tarjeta y categoría sean correctos. No lo añadas de nuevo.`
  }
  if (motivo === 'fallo_lectura') {
    return `El gasto «${nombre}» se guardó, pero no se pudo comprobar tus gastos fijos. Revisa en Gastos fijos si «${nombre}» aparece con sus cuotas; añádelo a mano solo si no está.`
  }
  return `El gasto «${nombre}» se guardó, pero no se pudo registrar en tus gastos fijos: las cuotas siguientes no se generarán solas. Añádelo a mano en Gastos fijos.`
}

export function mensajeFijosRepetidos(r: RepetidoFijo): string {
  return `Tienes ${r.cantidad} gastos fijos iguales llamados «${r.nombre}». Se generó una cuota por cada uno. Si es un duplicado, borra el sobrante en Gastos fijos.`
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
    return 'Formato de cuotas inválido. Usa número/número (ej.: 1/6)'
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
