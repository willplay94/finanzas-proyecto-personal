import { formatearMoneda } from '../../lib/moneda.ts'
import type { DatasetApilado, ValorCategorizado } from '../../lib/finanzas/analytics.ts'

// Solo presentación: convierte datos ya calculados (totales y datasets de analytics)
// en contenido para el tooltip. No calcula balances, cuotas ni períodos.

export interface FilaTooltip {
  etiqueta: string
  valor: string
  color?: string
}

export interface ContenidoTooltip {
  titulo: string
  total?: string
  filas: FilaTooltip[]
  nota?: string
}

function numero(v: number | undefined): number {
  return Number(v) || 0
}

/**
 * Contenido de una columna apilada. `totales[i]` es el total mensual ya calculado
 * por el llamador; las categorías (incluida "Otras", si existe) se listan siempre,
 * con 0 cuando no tienen gasto en ese mes, para que el desglose sea estable.
 */
export function contenidoColumnaApilada(
  labels: readonly string[],
  datasets: readonly DatasetApilado[],
  totales: readonly number[],
  i: number,
): ContenidoTooltip {
  const total = numero(totales[i])
  return {
    titulo: labels[i] ?? '',
    total: formatearMoneda(total),
    filas: datasets.map((d) => ({
      etiqueta: d.label,
      valor: formatearMoneda(numero(d.data[i])),
      color: d.color,
    })),
    nota: total === 0 ? 'Sin gastos en este mes' : undefined,
  }
}

/** Contenido de una fila del ranking: categoría y valor total en COP. */
export function contenidoRanking(fila: ValorCategorizado): ContenidoTooltip {
  return {
    titulo: fila.label,
    total: formatearMoneda(numero(fila.value)),
    filas: [],
  }
}

// Tono semántico de un valor monetario: positivo verde, negativo rojo, cero neutro.
export type TonoSemantico = 'success' | 'destructive' | 'muted'

export function tonoSemanticoValor(valor: number): TonoSemantico {
  const v = numero(valor)
  if (v > 0) return 'success'
  if (v < 0) return 'destructive'
  return 'muted'
}

export interface SerieContenidoCurva<T extends string> {
  nombre: string
  tono: T
  valores: readonly number[]
  tonoPorSigno?: boolean
}

export interface FilaCurvaTooltip<T extends string> {
  etiqueta: string
  valor: string
  tono: T | TonoSemantico
}

export interface ContenidoCurvaMes<T extends string> {
  titulo: string
  filas: FilaCurvaTooltip<T>[]
}

/**
 * Contenido de una curva para el mes `i`: una fila por serie con su valor en COP.
 * Si la serie usa `tonoPorSigno`, el tono de la fila sigue el signo del valor.
 * Índices sin valor cuentan como 0; sin series devuelve solo el título.
 */
export function contenidoCurvaMes<T extends string>(
  etiquetas: readonly string[],
  series: readonly SerieContenidoCurva<T>[],
  i: number,
): ContenidoCurvaMes<T> {
  return {
    titulo: etiquetas[i] ?? '',
    filas: series.map((s) => {
      const valor = numero(s.valores[i])
      return {
        etiqueta: s.nombre,
        valor: formatearMoneda(valor),
        tono: s.tonoPorSigno ? tonoSemanticoValor(valor) : s.tono,
      }
    }),
  }
}
