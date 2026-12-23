import { parsearCuotas } from './cuotas.ts'
import type { GastoFijoConfig } from './tipos.ts'

// Logica pura de control de deuda. Las deudas se calculan desde la tabla
// `gastos` (la misma del dashboard) mas la plantilla viva de
// config_gastos_fijos para lo futuro; las suscripciones siguen saliendo de
// config_gastos_fijos por categorias protegidas, sin tabla propia.
// Regla de pagadas (ajuste 2026-12-22 tras probar con datos reales): las
// cadenas suelen empezar a mitad (9/24, 2/18...) y pueden tener cuotas previas
// sin marcar. Para compras === 1, L = ultima cuota marcada como pagada (si no
// hay ninguna marcada, L = primera fila - 1; si no hay filas, L = la cuota
// actual de la plantilla viva) y las cuotas 1..L cuentan como pagadas, con
// fila o sin ella. El dinero pagado es la suma real de las filas con n <= L;
// las pagadas sin fila solo se cuentan (y se estiman con el monto de la
// plantilla viva, sin sumarlo a pagado). Para compras > 1 (gemelas/renovada)
// se mantiene "pagada = fila con recaudado_pagado === true", porque una
// "ultima pagada" mezclaria cadenas distintas.
// Se agrupa por nombre normalizado + total N. Una deuda es visible mientras
// tenga alguna fila sin pagar o una plantilla viva (cuotas parseables con
// actual < total); las cuotas futuras salen solo de la plantilla viva
// ((total - actual) x monto). sinRegistro cuenta los huecos posteriores a L sin
// fila ni plantilla (sin dinero); los anteriores a L son pagadasSinFila. En
// compras > 1 cuenta todo hueco sin fila. La regla N/N oculta del 2026-11-22 se revirtio
// por decision del usuario el 2026-12-22.

/** Fila de `gastos` con cuotas, tal como la lee deuda-servicio.ts. */
export interface GastoConCuotas {
  id: string
  nombre: string
  monto: number | string
  cuotas: string | null
  recaudado_pagado: boolean
  tipo_de_gasto?: string | null
  gastos_con_tarjeta?: string | null
  anio_periodo: number
  mes_periodo: number
  gasto_anual_id?: string | null
}

export interface CuotaSinPagar {
  id: string
  anio: number
  mes: number
  n: number
  total: number
  monto: number
}

export interface DeudaCalculada {
  clave: string
  nombre: string
  total: number
  /** Compras que comparten nombre y total (gemelas/renovada). */
  compras: number
  pagadas: number
  /** Suma real de los montos de las filas que cuentan como pagadas. */
  pagado: number
  /** Cuotas pagadas (n <= L) que no tienen fila; solo conteo. */
  pagadasSinFila: number
  /** Filas con n <= L sin recaudado_pagado: cuentan como pagadas pero no estan marcadas (0 si compras > 1). */
  sinMarcarComoPagadas: number
  /**
   * pagadasSinFila x monto de la plantilla viva o, si no hay, de la unica
   * plantilla (no viva) de la misma clave; null si no hay o es ambigua. No se suma a pagado.
   */
  pagadoEstimado: number | null
  /** Fila del mes mas reciente (empate: mayor n); null si no hay filas. */
  cuotaEnCurso: { n: number; total: number; anio: number; mes: number } | null
  sinPagar: CuotaSinPagar[]
  pendienteGenerado: number
  /** Cuotas que aun debe generar la plantilla viva. */
  porGenerar: number
  pendienteFuturo: number
  pendiente: number
  /** Cuotas posteriores a L (o, con compras > 1, cualquier hueco) sin fila ni plantilla; sin dinero. Nunca negativo (ver abajo). */
  sinRegistro: number
  /** Cargo mensual real: suma de las plantillas vivas; sin ellas, fila mas reciente (con compras > 1, suma de las filas de ese mes). */
  montoCuota: number
  tarjeta: string | null
  categoria: string | null
  /** pagadas / (N x compras), en porcentaje 0-100. */
  porcentaje: number
}

function claveGrupo(nombre: string, total: number): string {
  return `${nombre.trim().toLowerCase()}|${total}`
}

/**
 * Invariante: N x k = pagadas + sinPagar.length + porGenerar + sinRegistro.
 * Si el calculo diera negativo (filas duplicadas en exceso: mas filas + cuotas
 * por generar que N x k) sinRegistro se recorta a 0 y el invariante deja de
 * cumplirse; no se inventa dinero ni se descartan filas.
 */
export function calcularDeudas(
  gastos: readonly GastoConCuotas[],
  configs: readonly GastoFijoConfig[],
): DeudaCalculada[] {
  interface Fila {
    g: GastoConCuotas
    n: number
    monto: number
  }
  interface Grupo {
    total: number
    filas: Fila[]
    vivas: GastoFijoConfig[]
  }
  const grupos = new Map<string, Grupo>()
  const obtener = (nombre: string, total: number): Grupo => {
    const clave = claveGrupo(nombre, total)
    let grupo = grupos.get(clave)
    if (!grupo) {
      grupo = { total, filas: [], vivas: [] }
      grupos.set(clave, grupo)
    }
    return grupo
  }

  for (const g of gastos) {
    if (g.gasto_anual_id != null) continue
    const cuota = parsearCuotas(g.cuotas)
    if (!cuota) continue
    obtener(g.nombre, cuota.total).filas.push({ g, n: cuota.actual, monto: Number(g.monto) || 0 })
  }
  // Plantillas no vivas (actual >= total): solo sirven para estimar el monto de
  // las cuotas pagadas sin fila; no crean grupos ni afectan visibilidad.
  const noVivas = new Map<string, GastoFijoConfig[]>()
  for (const c of configs) {
    const cuota = parsearCuotas(c.cuotas)
    if (!cuota) continue
    if (cuota.actual >= cuota.total) {
      const clave = claveGrupo(c.nombre, cuota.total)
      noVivas.set(clave, [...(noVivas.get(clave) ?? []), c])
      continue
    }
    obtener(c.nombre, cuota.total).vivas.push(c)
  }

  const masReciente = (a: Fila, b: Fila) =>
    a.g.anio_periodo - b.g.anio_periodo || a.g.mes_periodo - b.g.mes_periodo || a.n - b.n

  const resultado: DeudaCalculada[] = []
  for (const [clave, grupo] of grupos) {
    const { total, filas, vivas } = grupo
    const porN = new Map<number, number>()
    for (const f of filas) porN.set(f.n, (porN.get(f.n) ?? 0) + 1)
    const compras = Math.max(1, vivas.length, ...porN.values())

    let pagadas: number
    let pagadasSinFila = 0
    let sinMarcarComoPagadas = 0
    let pagadoEstimado: number | null = null
    let pagado: number
    let sinPagarFilas: Fila[]
    if (compras === 1) {
      const marcadas = filas.filter((f) => f.g.recaudado_pagado === true).map((f) => f.n)
      const L =
        marcadas.length > 0
          ? Math.max(...marcadas)
          : filas.length > 0
            ? Math.min(...filas.map((f) => f.n)) - 1
            : (parsearCuotas(vivas[0]?.cuotas ?? null)?.actual ?? 0)
      pagadas = L
      const conFila = new Set(filas.filter((f) => f.n <= L).map((f) => f.n))
      pagadasSinFila = Math.max(0, L - conFila.size)
      // Estimado: plantilla viva; si no hay, la unica plantilla no viva de la clave.
      const previas = noVivas.get(clave) ?? []
      const plantillaEstimado = vivas[0] ?? (previas.length === 1 ? previas[0] : undefined)
      pagadoEstimado = plantillaEstimado
        ? pagadasSinFila * (Number(plantillaEstimado.monto) || 0)
        : null
      sinMarcarComoPagadas = filas.filter((f) => f.n <= L && f.g.recaudado_pagado !== true).length
      pagado = filas.filter((f) => f.n <= L).reduce((s, f) => s + f.monto, 0)
      sinPagarFilas = filas.filter((f) => f.n > L).sort(masReciente)
    } else {
      const pagadasFilas = filas.filter((f) => f.g.recaudado_pagado === true)
      pagadas = pagadasFilas.length
      pagado = pagadasFilas.reduce((s, f) => s + f.monto, 0)
      sinPagarFilas = filas.filter((f) => f.g.recaudado_pagado !== true).sort(masReciente)
    }
    if (sinPagarFilas.length === 0 && vivas.length === 0) continue

    const sinPagar: CuotaSinPagar[] = sinPagarFilas.map((f) => ({
      id: f.g.id,
      anio: f.g.anio_periodo,
      mes: f.g.mes_periodo,
      n: f.n,
      total,
      monto: f.monto,
    }))
    const pendienteGenerado = sinPagar.reduce((s, c) => s + c.monto, 0)

    let porGenerar = 0
    let pendienteFuturo = 0
    for (const c of vivas) {
      const cuota = parsearCuotas(c.cuotas)
      if (!cuota) continue
      const faltan = cuota.total - cuota.actual
      porGenerar += faltan
      pendienteFuturo += faltan * (Number(c.monto) || 0)
    }

    const sinRegistro =
      compras === 1
        ? Math.max(0, total - pagadas - sinPagarFilas.length - porGenerar)
        : Math.max(0, total * compras - filas.length - porGenerar)

    const ordenadas = [...filas].sort(masReciente)
    const ultima = ordenadas[ordenadas.length - 1]
    const montoCuota =
      vivas.length > 0
        ? vivas.reduce((s, c) => s + (Number(c.monto) || 0), 0)
        : compras > 1 && ultima
          ? filas
              .filter(
                (f) =>
                  f.g.anio_periodo === ultima.g.anio_periodo &&
                  f.g.mes_periodo === ultima.g.mes_periodo,
              )
              .reduce((s, f) => s + f.monto, 0)
          : (ultima?.monto ?? 0)
    const nombre = ultima?.g.nombre ?? vivas[0]?.nombre ?? ''
    const origen = vivas[0] ?? ultima?.g

    resultado.push({
      clave,
      nombre,
      total,
      compras,
      pagadas,
      pagado,
      pagadasSinFila,
      sinMarcarComoPagadas,
      pagadoEstimado,
      cuotaEnCurso: ultima
        ? { n: ultima.n, total, anio: ultima.g.anio_periodo, mes: ultima.g.mes_periodo }
        : null,
      sinPagar,
      pendienteGenerado,
      porGenerar,
      pendienteFuturo,
      pendiente: pendienteGenerado + pendienteFuturo,
      sinRegistro,
      montoCuota,
      tarjeta: origen?.gastos_con_tarjeta ?? null,
      categoria: origen?.tipo_de_gasto ?? null,
      porcentaje: Math.min((pagadas / (total * compras)) * 100, 100),
    })
  }
  return resultado.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

export const NOMBRES_CATEGORIA_SUSCRIPCION = [
  'suscripciones',
  'suscripcion',
  'suscripción',
  'subscripciones',
] as const

export function esSuscripcion(categoria: string | null): boolean {
  if (!categoria) return false
  return (NOMBRES_CATEGORIA_SUSCRIPCION as readonly string[]).includes(
    categoria.trim().toLowerCase(),
  )
}

export function suscripcionesDe(registros: readonly GastoFijoConfig[]): GastoFijoConfig[] {
  return registros.filter((r) => esSuscripcion(r.tipo_de_gasto))
}

export function costoAnualSuscripcion(mensual: number): number {
  return (Number(mensual) || 0) * 12
}

export interface ResumenDeuda {
  cantidadDeudas: number
  pendienteDeudas: number
  /** Suma de la cuota mensual (montoCuota) de todas las deudas activas. */
  cuotasDelMes: number
  cantidadSuscripciones: number
  mensualSuscripciones: number
  anualSuscripciones: number
}

export function resumenDeuda(
  deudas: readonly DeudaCalculada[],
  suscripciones: readonly GastoFijoConfig[],
): ResumenDeuda {
  const mensual = suscripciones.reduce((sum, s) => sum + (Number(s.monto) || 0), 0)
  return {
    cantidadDeudas: deudas.length,
    pendienteDeudas: deudas.reduce((sum, d) => sum + d.pendiente, 0),
    cuotasDelMes: deudas.reduce((sum, d) => sum + d.montoCuota, 0),
    cantidadSuscripciones: suscripciones.length,
    mensualSuscripciones: mensual,
    anualSuscripciones: mensual * 12,
  }
}

export interface FilaDeudaPorTarjeta {
  /** Clave estable y unica por fila ('otros' o 'tarjeta:<nombre normalizado>'); apta como key. */
  clave: string
  nombre: string
  /** true solo para el grupo de deudas sin tarjeta; no depende del texto del nombre. */
  esOtros: boolean
  /** Cantidad de deudas (no de compras). */
  cantidad: number
  pendiente: number
}

export interface DeudaPorTarjeta {
  filas: FilaDeudaPorTarjeta[]
  /** Igual a resumenDeuda(...).pendienteDeudas. */
  total: number
}

/**
 * Agrupa las deudas activas por tarjeta (trim + minusculas). Las que no tienen
 * tarjeta van al final en el grupo «Otros», identificado por marca propia.
 */
export function deudaPorTarjeta(deudas: readonly DeudaCalculada[]): DeudaPorTarjeta {
  const grupos = new Map<string, FilaDeudaPorTarjeta>()
  let otros: FilaDeudaPorTarjeta | null = null
  for (const d of deudas) {
    const nombre = d.tarjeta?.trim() ?? ''
    if (nombre === '') {
      otros ??= { clave: 'otros', nombre: 'Otros', esOtros: true, cantidad: 0, pendiente: 0 }
      otros.cantidad += 1
      otros.pendiente += d.pendiente
      continue
    }
    const clave = nombre.toLowerCase()
    let fila = grupos.get(clave)
    if (!fila) {
      fila = { clave: `tarjeta:${clave}`, nombre, esOtros: false, cantidad: 0, pendiente: 0 }
      grupos.set(clave, fila)
    }
    fila.cantidad += 1
    fila.pendiente += d.pendiente
  }
  const filas = [...grupos.values()].sort(
    (a, b) => b.pendiente - a.pendiente || a.nombre.localeCompare(b.nombre, 'es'),
  )
  if (otros) filas.push(otros)
  return { filas, total: deudas.reduce((sum, d) => sum + d.pendiente, 0) }
}
