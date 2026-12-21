import { montoPorCuota, parsearCuotas } from './cuotas.ts'
import { calcularPeriodo, DIA_CORTE_DEFAULT } from './periodo.ts'
import type { GastoMes, IngresoMes } from './resumen.ts'
import type { PeriodoAsignado, Tarjeta } from './tipos.ts'

// Reglas de guardarGasto/guardarIngreso (js/gastos.js, js/ingresos.js):
// obligatorios, cuotas en formato n/n, con cuotas el gasto pasa a Fijo y
// al crear se guarda el monto por cuota; el periodo sale de la fecha con
// el corte de la tarjeta elegida.

export interface GastoDatos {
  nombre: string
  monto: number
  tipo_de_gasto: string
  gasto_fijo_variable: string
  gastos_con_tarjeta: string
  cuotas: string
  prioridad: string
  fecha_gasto: string
}

export interface IngresoDatos {
  nombre: string
  monto: number
  tipo_de_ingreso: string
  ingreso_fijo_variable: string
  fecha_ingreso: string
}

export type GastoMesCompleto = GastoMes & { prioridad: string | null }
export type IngresoMesCompleto = IngresoMes

export function diaCorteParaTarjeta(
  tarjetas: readonly Tarjeta[],
  nombreTarjeta: string,
): number {
  const tarjeta = tarjetas.find((t) => t.nombre === nombreTarjeta)
  return tarjeta?.dia_corte ?? DIA_CORTE_DEFAULT
}

export function periodoParaGasto(datos: GastoDatos, tarjetas: readonly Tarjeta[]): PeriodoAsignado {
  const esTarjeta = !!datos.gastos_con_tarjeta
  return calcularPeriodo(datos.fecha_gasto, esTarjeta, diaCorteParaTarjeta(tarjetas, datos.gastos_con_tarjeta))
}

export function periodoParaIngreso(fechaIngreso: string): PeriodoAsignado {
  const d = new Date(fechaIngreso + 'T00:00:00')
  return { mes_periodo: d.getMonth() + 1, anio_periodo: d.getFullYear() }
}

export interface GastoPreparado {
  datos: GastoDatos
  avisos: string[]
}

export function prepararGastoParaGuardar(
  datos: GastoDatos,
  esNuevo: boolean,
): { error: string } | GastoPreparado {
  if (!datos.nombre.trim() || !datos.monto || !datos.fecha_gasto) {
    return { error: 'Completa los campos obligatorios' }
  }
  const listo: GastoDatos = { ...datos, nombre: datos.nombre.trim(), cuotas: datos.cuotas.trim() }
  const avisos: string[] = []

  if (listo.cuotas) {
    const cuota = parsearCuotas(listo.cuotas)
    if (!cuota) return { error: 'Formato de cuotas inválido. Usa número/número (ej.: 1/6)' }
    if (listo.gasto_fijo_variable !== 'Fijo') {
      listo.gasto_fijo_variable = 'Fijo'
      avisos.push('Los gastos con cuotas se registran como Fijo para el seguimiento automatico')
    }
    if (esNuevo && cuota.total > 1 && listo.monto > 0) {
      listo.monto = montoPorCuota(listo.monto, cuota)
      avisos.push(`Se guarda el monto por cuota (total dividido entre ${cuota.total})`)
    }
  }
  return { datos: listo, avisos }
}

export function validarIngresoParaGuardar(datos: IngresoDatos): string | null {
  if (!datos.nombre.trim() || !datos.monto || !datos.fecha_ingreso) {
    return 'Completa los campos obligatorios'
  }
  return null
}

// --- Usuarios admin: mismas reglas que js/usuarios-page.js ---

export const ADMIN_EMAIL = 'willadrosi@gmail.com'

export function esAdministrador(email: string | null | undefined): boolean {
  return (email ?? '').toLowerCase() === ADMIN_EMAIL
}

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function validarNuevoUsuario(
  email: string,
  nombre: string,
  password: string,
  repetir: string,
): string | null {
  if (!email.trim() || !emailValido(email.trim())) return 'Escribe un email válido.'
  if (!nombre.trim()) return 'Escribe el nombre del usuario.'
  if (nombre.trim().length > 60) return 'El nombre no puede superar 60 caracteres.'
  if (password.length < 6) return 'La contraseña debe tener al menos 6 caracteres.'
  if (password !== repetir) return 'La contraseña y su repetición no coinciden.'
  return null
}

export function validarEditarUsuario(nombre: string): string | null {
  if (!nombre.trim()) return 'Escribe el nombre del usuario.'
  if (nombre.trim().length > 60) return 'El nombre no puede superar 60 caracteres.'
  return null
}

export function validarPasswordAdmin(password: string, repetir: string): string | null {
  if (password.length < 6) return 'La contraseña debe tener al menos 6 caracteres.'
  if (password !== repetir) return 'La contraseña y su repetición no coinciden.'
  return null
}

// El admin no puede desactivarse a sí mismo (el servidor revalida).
export function esElPropioAdmin(
  usuario: { id: string; email: string },
  sesionUserId: string,
): boolean {
  return usuario.id === sesionUserId || usuario.email.toLowerCase() === ADMIN_EMAIL
}
