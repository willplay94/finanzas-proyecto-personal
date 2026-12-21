import type { Periodo } from './tipos.ts'

// Lógica pura del diálogo «+ Nuevo Mes»: qué mes sugerir y si ya existe.

export interface MesAnio {
  anio: number
  mes: number
}

// Sugiere el mes siguiente al período más reciente existente (por año y
// mes, no por el orden del arreglo). Sin períodos, sugiere el mes de `hoy`.
export function sugerirMesNuevo(periodos: ReadonlyArray<Pick<Periodo, 'anio' | 'mes'>>, hoy: Date): MesAnio {
  let ultimo: MesAnio | null = null
  for (const p of periodos) {
    if (!ultimo || p.anio > ultimo.anio || (p.anio === ultimo.anio && p.mes > ultimo.mes)) {
      ultimo = { anio: p.anio, mes: p.mes }
    }
  }
  if (!ultimo) return { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1 }
  return ultimo.mes >= 12 ? { anio: ultimo.anio + 1, mes: 1 } : { anio: ultimo.anio, mes: ultimo.mes + 1 }
}

export function periodoYaExiste(
  periodos: ReadonlyArray<Pick<Periodo, 'anio' | 'mes'>>,
  anio: number,
  mes: number,
): boolean {
  return periodos.some((p) => p.anio === anio && p.mes === mes)
}

// Años ofrecidos en el selector: de un año antes de hoy a dos después, más
// el sugerido (por si el último período queda fuera de ese rango).
export function aniosParaNuevoMes(sugerido: MesAnio, hoy: Date): number[] {
  const base = hoy.getFullYear()
  const set = new Set<number>([base - 1, base, base + 1, base + 2, sugerido.anio])
  return [...set].sort((a, b) => a - b)
}

export interface EvaluacionMesNuevo {
  /**
   * 'anterior': el mes elegido es anterior al período más reciente (las cuotas
   * avanzarían otra vez y quedarían un mes adelantadas, igual que en el legacy).
   * 'hueco': salta uno o más meses respecto al último. 'normal': el siguiente,
   * uno que ya existe o no hay períodos.
   */
  tipo: 'normal' | 'anterior' | 'hueco'
  ultimo: MesAnio | null
  /** Meses que quedan sin crear entre el último período y el elegido (solo 'hueco'). */
  mesesSaltados: number
}

export function evaluarMesNuevo(
  periodos: ReadonlyArray<Pick<Periodo, 'anio' | 'mes'>>,
  anio: number,
  mes: number,
): EvaluacionMesNuevo {
  let ultimo: MesAnio | null = null
  for (const p of periodos) {
    if (!ultimo || p.anio * 12 + p.mes > ultimo.anio * 12 + ultimo.mes) ultimo = { anio: p.anio, mes: p.mes }
  }
  if (!ultimo || periodoYaExiste(periodos, anio, mes)) return { tipo: 'normal', ultimo, mesesSaltados: 0 }
  const diferencia = anio * 12 + mes - (ultimo.anio * 12 + ultimo.mes)
  if (diferencia < 0) return { tipo: 'anterior', ultimo, mesesSaltados: 0 }
  if (diferencia > 1) return { tipo: 'hueco', ultimo, mesesSaltados: diferencia - 1 }
  return { tipo: 'normal', ultimo, mesesSaltados: 0 }
}

// Mientras un mes de la sesión esté a medias no se crea otro: el aviso de fallo y el
// botón «Completar el mes» se refieren a un único mes. Devuelve el motivo o null.
// Con `conSalida` (desde los formularios de movimientos) el texto indica cómo salir del bloqueo.
export function motivoBloqueoNuevoMes(
  incompleto: MesAnio | null,
  nombreMes: (mes: number) => string,
  conSalida = false,
): string | null {
  if (!incompleto) return null
  const mes = `${nombreMes(incompleto.mes)} ${incompleto.anio}`
  return conSalida
    ? `Primero completa ${mes}: abre «+ Nuevo mes» y pulsa «Completar el mes» o «Dejar así, lo reviso a mano».`
    : `Primero completa ${mes}.`
}
