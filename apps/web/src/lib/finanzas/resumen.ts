// Totales del mes calculados localmente, espejo del SQL documentado de
// la RPC balance_mensual: ingresos del periodo, gastos separados por
// gastos_con_tarjeta IS NULL / IS NOT NULL, y balance = ingresos - gastos.
// Sirve para contrastar en pantalla contra la RPC (paridad).

export interface MovimientoMes {
  nombre: string
  monto: number
  recaudado_pagado: boolean
}

export interface GastoMes extends MovimientoMes {
  id: string
  tipo_de_gasto: string
  gasto_fijo_variable: string
  gastos_con_tarjeta: string | null
  cuotas: string | null
  prioridad: string | null
  fecha_gasto: string | null
  /** Plan anual que materializó este gasto; la consulta del mes lo trae con select('*'). */
  gasto_anual_id?: string | null
}

export interface IngresoMes extends MovimientoMes {
  id: string
  tipo_de_ingreso: string
  ingreso_fijo_variable: string
  fecha_ingreso: string | null
}

export interface BalanceMensual {
  total_ingresos: number
  total_gastos_sin_tarjeta: number
  total_gastos_tarjeta: number
  total_gastos: number
  balance: number
}

export function calcularBalanceLocal(
  gastos: readonly GastoMes[],
  ingresos: readonly IngresoMes[],
): BalanceMensual {
  const totalIngresos = ingresos.reduce((acc, i) => acc + (Number(i.monto) || 0), 0)
  let sinTarjeta = 0
  let conTarjeta = 0
  for (const g of gastos) {
    const monto = Number(g.monto) || 0
    if (g.gastos_con_tarjeta === null || g.gastos_con_tarjeta === undefined) {
      sinTarjeta += monto
    } else {
      conTarjeta += monto
    }
  }
  const totalGastos = sinTarjeta + conTarjeta
  return {
    total_ingresos: totalIngresos,
    total_gastos_sin_tarjeta: sinTarjeta,
    total_gastos_tarjeta: conTarjeta,
    total_gastos: totalGastos,
    balance: totalIngresos - totalGastos,
  }
}

// Tasa de ahorro del header del dashboard legacy: balance / ingresos.
// Null cuando no hay ingresos (el legacy muestra otro texto en ese caso).
export function tasaAhorro(balance: BalanceMensual): number | null {
  return balance.total_ingresos > 0 ? (balance.balance / balance.total_ingresos) * 100 : null
}
