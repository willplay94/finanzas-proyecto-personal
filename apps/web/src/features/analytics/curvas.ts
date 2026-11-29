// Geometría pura de las curvas temporales de Analytics (SVG propio, sin librerías).
// Porta la idea de areaTrend/smooth de js/charts-builders.js: la curva suavizada
// solo cambia el trazo; cada punto y su valor corresponden a un período real.

export interface DimensionesCurva {
  ancho: number
  alto: number
  padIzq: number
  padDer: number
  padSup: number
  padInf: number
}

export interface Dominio {
  min: number
  max: number
}

export interface PuntoCurva {
  x: number
  y: number
}

export const DIMENSIONES_CURVA: DimensionesCurva = {
  ancho: 560,
  alto: 210,
  padIzq: 8,
  padDer: 8,
  padSup: 12,
  padInf: 24,
}

const finito = (v: number): number => (Number.isFinite(v) ? v : 0)

// El dominio siempre incluye el cero (así los negativos y la línea base quedan
// bien ubicados) y deja un margen del 8% del rango en ambos extremos.
export function dominioValores(valores: readonly number[]): Dominio {
  const xs = valores.filter((v) => Number.isFinite(v))
  const min = Math.min(0, ...xs)
  const max = Math.max(0, ...xs)
  if (max === min) return { min: 0, max: 1 }
  const margen = (max - min) * 0.08
  return { min: min - margen, max: max + margen }
}

export function escalaY(dom: Dominio, dim: DimensionesCurva): (v: number) => number {
  const alto = dim.alto - dim.padSup - dim.padInf
  return (v) => dim.padSup + alto * (1 - (finito(v) - dom.min) / (dom.max - dom.min))
}

export function escalaX(n: number, dim: DimensionesCurva): (i: number) => number {
  const ancho = dim.ancho - dim.padIzq - dim.padDer
  if (n <= 1) return () => dim.padIzq + ancho / 2
  return (i) => dim.padIzq + ancho * (i / (n - 1))
}

export function puntosCurva(valores: readonly number[], dim: DimensionesCurva, dom: Dominio): PuntoCurva[] {
  const X = escalaX(valores.length, dim)
  const Y = escalaY(dom, dim)
  return valores.map((v, i) => ({ x: X(i), y: Y(v) }))
}

// Catmull-Rom convertido a Bézier cúbica: la curva pasa por todos los puntos.
// Las coordenadas Y de los controles se limitan al rango de los dos extremos de
// cada segmento: por la propiedad de envolvente convexa, el trazo no sobrepasa
// un máximo o mínimo que no existe entre puntos reales.
export function trazoSuavizado(puntos: readonly PuntoCurva[], tension = 0.5): string {
  if (puntos.length < 2) return ''
  const f = (n: number) => n.toFixed(1)
  let d = `M ${f(puntos[0]!.x)} ${f(puntos[0]!.y)}`
  for (let i = 0; i < puntos.length - 1; i++) {
    const p0 = puntos[i - 1] ?? puntos[i]!
    const p1 = puntos[i]!
    const p2 = puntos[i + 1]!
    const p3 = puntos[i + 2] ?? p2
    const minY = Math.min(p1.y, p2.y)
    const maxY = Math.max(p1.y, p2.y)
    const acotar = (y: number) => Math.min(maxY, Math.max(minY, y))
    const c1x = p1.x + ((p2.x - p0.x) / 6) * tension
    const c1y = acotar(p1.y + ((p2.y - p0.y) / 6) * tension)
    const c2x = p2.x - ((p3.x - p1.x) / 6) * tension
    const c2y = acotar(p2.y - ((p3.y - p1.y) / 6) * tension)
    d += ` C ${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2.x)} ${f(p2.y)}`
  }
  return d
}

// baseY es la coordenada SVG de la línea base real (Y(0)); el área se cierra ahí.
export function trazoArea(puntos: readonly PuntoCurva[], baseY: number): string {
  if (puntos.length < 2) return ''
  const base = baseY.toFixed(1)
  const primero = puntos[0]!
  const ultimo = puntos[puntos.length - 1]!
  return `${trazoSuavizado(puntos)} L ${ultimo.x.toFixed(1)} ${base} L ${primero.x.toFixed(1)} ${base} Z`
}

// Etiquetas dispersas cuando hay muchos meses (como el legacy): pares y la última.
// Si n es par, la última (n-1) es impar y se fuerza; se omite n-2 para que no colisione.
export function etiquetasVisibles(n: number): number[] {
  const indices: number[] = []
  for (let i = 0; i < n; i++) {
    if (n > 8 && i % 2 !== 0 && i !== n - 1) continue
    if (n > 8 && n % 2 === 0 && i === n - 2) continue
    indices.push(i)
  }
  return indices
}

// Anclaje del texto: la primera etiqueta crece hacia la derecha, la última hacia la izquierda.
export function anclajEtiqueta(i: number, n: number): 'start' | 'middle' | 'end' {
  if (n <= 1) return 'middle'
  if (i === 0) return 'start'
  if (i === n - 1) return 'end'
  return 'middle'
}

export interface ZonaCurva {
  x0: number
  x1: number
}

// Zonas contiguas y sin solapes que cubren el área útil: cada período ocupa su
// tramo entre los puntos vecinos (X(i) ± paso/2), recortado a los límites del área.
export function zonasCurva(n: number, dim: DimensionesCurva): ZonaCurva[] {
  const izq = dim.padIzq
  const der = dim.ancho - dim.padDer
  if (n <= 0) return []
  if (n === 1) return [{ x0: izq, x1: der }]
  const X = escalaX(n, dim)
  const mitad = (der - izq) / (n - 1) / 2
  return Array.from({ length: n }, (_, i) => ({
    x0: Math.max(izq, X(i) - mitad),
    x1: Math.min(der, X(i) + mitad),
  }))
}

export type AlineacionTooltip = 'izquierda' | 'centro' | 'derecha'

// El tooltip se ancla al borde del mes en los extremos para no salir del gráfico.
export function alineacionTooltip(i: number, n: number): AlineacionTooltip {
  if (n > 1 && i === 0) return 'izquierda'
  if (n > 1 && i === n - 1) return 'derecha'
  return 'centro'
}
