import { cuotaCompletada, parsearCuotas } from './cuotas.ts'
import type { GastoFijoConfig } from './tipos.ts'

// Logica pura de control de deuda, fiel a js/control-deuda.js.
// La fuente es config_gastos_fijos: una deuda activa es un registro con
// cuotas parseables y una suscripcion se reconoce por categorias
// protegidas, sin tabla propia.
// Una deuda con ciclo completado (actual >= total, p. ej. 6/6) deja de
// mostrarse en Deudas activas; no se borra el registro ni se muestra historial.

// Deuda activa: cuotas parseables con actual < total.
export function esDeudaActiva(cuotas: string | null | undefined): boolean {
  const cuota = parsearCuotas(cuotas)
  return cuota !== null && !cuotaCompletada(cuota)
}

// Deuda con ciclo completado: cuotas parseables con actual >= total.
export function esDeudaCompletada(cuotas: string | null | undefined): boolean {
  const cuota = parsearCuotas(cuotas)
  return cuota !== null && cuotaCompletada(cuota)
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

export function separarControlDeuda(registros: readonly GastoFijoConfig[]): {
  deudas: GastoFijoConfig[]
  suscripciones: GastoFijoConfig[]
} {
  return {
    deudas: registros.filter((r) => esDeudaActiva(r.cuotas)),
    suscripciones: registros.filter((r) => esSuscripcion(r.tipo_de_gasto)),
  }
}

export interface ProgresoDeuda {
  pagadas: number
  total: number
  cuotaTexto: string
  montoCuota: number
  totalDeuda: number
  pagado: number
  pendiente: number
  porcentaje: number
}

// Las cuotas ya pagadas se limitan al total (Math.min del legacy).
export function progresoDeuda(registro: GastoFijoConfig): ProgresoDeuda | null {
  const cuota = parsearCuotas(registro.cuotas)
  if (!cuota) return null
  const pagadas = Math.min(cuota.actual, cuota.total)
  const monto = Number(registro.monto) || 0
  return {
    pagadas,
    total: cuota.total,
    cuotaTexto: `${pagadas}/${cuota.total}`,
    montoCuota: monto,
    totalDeuda: monto * cuota.total,
    pagado: monto * pagadas,
    pendiente: monto * (cuota.total - pagadas),
    porcentaje: cuota.total > 0 ? Math.min((pagadas / cuota.total) * 100, 100) : 0,
  }
}

export function costoAnualSuscripcion(mensual: number): number {
  return (Number(mensual) || 0) * 12
}

export interface ResumenDeuda {
  cantidadDeudas: number
  pendienteDeudas: number
  cantidadSuscripciones: number
  mensualSuscripciones: number
  anualSuscripciones: number
}

export function resumenDeuda(
  deudas: readonly GastoFijoConfig[],
  suscripciones: readonly GastoFijoConfig[],
): ResumenDeuda {
  // Defensa profunda: solo las deudas activas cuentan, aunque lleguen mezcladas.
  const activas = deudas.filter((d) => esDeudaActiva(d.cuotas))
  const pendienteDeudas = activas.reduce((sum, d) => {
    const progreso = progresoDeuda(d)
    return progreso ? sum + progreso.pendiente : sum
  }, 0)
  const mensual = suscripciones.reduce((sum, s) => sum + (Number(s.monto) || 0), 0)
  return {
    cantidadDeudas: activas.length,
    pendienteDeudas,
    cantidadSuscripciones: suscripciones.length,
    mensualSuscripciones: mensual,
    anualSuscripciones: mensual * 12,
  }
}
