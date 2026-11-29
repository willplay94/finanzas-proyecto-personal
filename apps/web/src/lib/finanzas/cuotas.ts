// Porte fiel de parsearCuotas() en js/utils.js y de las reglas de avance,
// reversión y división de monto en js/periodos.js y js/gastos.js (legacy).
// Los gastos con cuotas participan del flujo de fijos.

export interface Cuota {
  actual: number
  total: number
}

export function parsearCuotas(str: string | null | undefined): Cuota | null {
  if (!str || typeof str !== 'string') return null
  const match = str.trim().match(/^(\d+)\/(\d+)$/)
  if (!match) return null
  const actual = parseInt(match[1] ?? '', 10)
  const total = parseInt(match[2] ?? '', 10)
  if (actual <= 0 || total <= 0) return null
  return { actual, total }
}

export function formatearCuotas(cuota: Cuota): string {
  return `${cuota.actual}/${cuota.total}`
}

export function cuotaCompletada(cuota: Cuota): boolean {
  return cuota.actual >= cuota.total
}

// Al duplicar al mes siguiente la cuota avanza en 1; si el texto no es una
// cuota valida se conserva tal cual, igual que el legacy.
export function avanzarCuotas(cuotas: string | null): string | null {
  const cuota = parsearCuotas(cuotas)
  return cuota ? formatearCuotas({ actual: cuota.actual + 1, total: cuota.total }) : cuotas
}

// Reversion al eliminar un mes (revertirCuotasDeMes): si quedan otros
// gastos del mismo nombre con el mismo total, la config toma el mayor
// actual restante; si no, retrocede en 1 sin bajar de 0.
export function calcularCuotaRevertida(cuotaGasto: Cuota, otras: Array<string | null>): string {
  let maxActual = 0
  let hayOtras = false
  for (const texto of otras) {
    const c = parsearCuotas(texto)
    if (c && c.total === cuotaGasto.total) {
      hayOtras = true
      if (c.actual > maxActual) maxActual = c.actual
    }
  }
  const nuevoActual = hayOtras ? maxActual : Math.max(cuotaGasto.actual - 1, 0)
  return formatearCuotas({ actual: nuevoActual, total: cuotaGasto.total })
}

// Al crear un gasto con cuotas se guarda el monto por cuota: el total
// dividido entre el numero de cuotas (redondeado), solo si total > 1.
export function montoPorCuota(montoTotal: number, cuota: Cuota): number {
  if (cuota.total > 1 && montoTotal > 0) {
    return Math.round(montoTotal / cuota.total)
  }
  return montoTotal
}
