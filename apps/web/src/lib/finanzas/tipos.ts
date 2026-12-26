// Tipos del dominio financiero. Reflejan las filas que el legacy lee/escribe
// en Supabase (js/periodos.js, js/gastos.js). Ya existe ../database.types.ts
// generado desde el proyecto real, pero estos tipos siguen a mano; derivarlos
// de el queda pendiente como cambio aparte.

export interface Periodo {
  anio: number
  mes: number
}

export interface PeriodoAsignado {
  mes_periodo: number
  anio_periodo: number
}

export interface GastoFijoConfig {
  id: string
  nombre: string
  monto: number
  tipo_de_gasto: string
  gastos_con_tarjeta: string | null
  cuotas: string | null
  prioridad: string | null
}

export interface IngresoFijoConfig {
  id: string
  nombre: string
  monto: number
  tipo_de_ingreso: string
}

export interface GastoInsert {
  user_id: string
  nombre: string
  monto: number
  tipo_de_gasto: string
  gasto_fijo_variable: 'Fijo'
  gastos_con_tarjeta?: string | null
  cuotas?: string | null
  prioridad?: string | null
  recaudado_pagado: false
  fecha_gasto: string
  mes_periodo: number
  anio_periodo: number
  gasto_anual_id?: string
}

export interface IngresoInsert {
  user_id: string
  nombre: string
  monto: number
  tipo_de_ingreso: string
  ingreso_fijo_variable: 'Fijo'
  recaudado_pagado: false
  fecha_ingreso: string
  mes_periodo: number
  anio_periodo: number
}

export interface EntradaPlanAnual {
  gasto_anual_id: string
  nombre: string
  monto: number
}

export interface ActualizacionCuota {
  id: string
  cuotas: string
}

export interface Categoria {
  id: string
  nombre: string
  color: string | null
  icono: string | null
  activa: boolean
}

export interface Tarjeta {
  id: string
  nombre: string
  dia_corte: number | null
}

export type GastoFijoDatos = Omit<GastoFijoConfig, 'id'>
export type IngresoFijoDatos = Omit<IngresoFijoConfig, 'id'>

export interface PlanAnualPendiente {
  id: string
  gasto_anual_id: string
  nombre: string
  monto: number
  mes_periodo: number
  anio_periodo: number
}

export interface GastoAnual {
  id: string
  nombre: string
  monto_total: number
  fecha_vencimiento: string | null
  notas: string | null
}

export interface GastoAnualDatos {
  nombre: string
  monto_total: number
  fecha_vencimiento: string | null
  notas: string | null
}

export interface CuotaPlanAnual {
  mes_periodo: number
  anio_periodo: number
  monto: number
}

export interface PlanAnualFila extends CuotaPlanAnual {
  id: string
  gasto_anual_id: string
}

export interface GastoVinculado {
  id: string
  gasto_anual_id: string
  recaudado_pagado: boolean
  monto: number
  mes_periodo: number
  anio_periodo: number
}
