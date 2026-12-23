import type { PeriodoAsignado } from './tipos.ts'

// Porte fiel de calcularPeriodo() en js/utils.js (legacy).
// Regla: un gasto con tarjeta posterior al dia de corte pertenece al
// periodo del mes siguiente. El dia de corte es configurable: viene de
// tarjetas.dia_corte y solo usa 15 como valor por defecto.
export const DIA_CORTE_DEFAULT = 15

export function calcularPeriodo(
  fecha: string,
  esTarjeta: boolean,
  diaCorte: number = DIA_CORTE_DEFAULT,
): PeriodoAsignado {
  const d = new Date(fecha + 'T00:00:00')
  let anio = d.getFullYear()
  let mes = d.getMonth() + 1
  const dia = d.getDate()

  if (esTarjeta && dia > diaCorte) {
    mes++
    if (mes > 12) {
      mes = 1
      anio++
    }
  }

  return { mes_periodo: mes, anio_periodo: anio }
}

const NOMBRES_MES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

export function nombreMes(mes: number): string {
  return NOMBRES_MES[mes - 1] ?? ''
}

const NOMBRES_MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function nombreMesCorto(mes: number): string {
  return NOMBRES_MES_CORTO[mes - 1] ?? String(mes)
}

// Fecha que el legacy asigna a los registros duplicados/materializados
// al crear un mes: el dia 1 del periodo.
export function fechaPrimeroDelMes(anio: number, mes: number): string {
  return `${anio}-${String(mes).padStart(2, '0')}-01`
}
