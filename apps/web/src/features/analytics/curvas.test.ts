import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  DIMENSIONES_CURVA,
  dominioValores,
  escalaX,
  escalaY,
  anclajEtiqueta,
  etiquetasVisibles,
  puntosCurva,
  trazoArea,
  trazoSuavizado,
  alineacionTooltip,
  zonasCurva,
} from './curvas.ts'

const dim = DIMENSIONES_CURVA

test('dominioValores: vacío o solo ceros usa un dominio por defecto sin división por cero', () => {
  assert.deepEqual(dominioValores([]), { min: 0, max: 1 })
  assert.deepEqual(dominioValores([0, 0, 0]), { min: 0, max: 1 })
})

test('dominioValores: siempre incluye el cero, incluso con valores positivos o negativos', () => {
  const pos = dominioValores([100, 200])
  assert.ok(pos.min < 0 && pos.max > 200)
  const neg = dominioValores([-300, -50])
  assert.ok(neg.min < -300 && neg.max > 0)
})

test('dominioValores: ignora valores no finitos', () => {
  const d = dominioValores([Number.NaN, 500, Number.POSITIVE_INFINITY])
  assert.ok(Number.isFinite(d.min) && Number.isFinite(d.max))
  assert.ok(d.max > 500)
})

test('escalaY: valores mayores quedan más arriba (y menor) y el cero cae en la línea base', () => {
  const dom = dominioValores([-200, 0, 400])
  const Y = escalaY(dom, dim)
  assert.ok(Y(400) < Y(0))
  assert.ok(Y(0) < Y(-200))
  const alto = dim.alto - dim.padSup - dim.padInf
  assert.ok(Y(dom.max) >= dim.padSup - 1e-9)
  assert.ok(Y(dom.min) <= dim.padSup + alto + 1e-9)
})

test('escalaX: un solo punto se centra; varios van de borde a borde del área útil', () => {
  assert.equal(escalaX(1, dim)(0), dim.padIzq + (dim.ancho - dim.padIzq - dim.padDer) / 2)
  const X = escalaX(3, dim)
  assert.equal(X(0), dim.padIzq)
  assert.equal(X(2), dim.ancho - dim.padDer)
})

test('puntosCurva: un punto por período real, en el mismo orden y con sus valores', () => {
  const valores = [-100, 0, 250]
  const dom = dominioValores(valores)
  const puntos = puntosCurva(valores, dim, dom)
  assert.equal(puntos.length, 3)
  const Y = escalaY(dom, dim)
  assert.equal(puntos[1]!.y, Y(0))
  assert.equal(puntos[0]!.y, Y(-100))
  assert.ok(puntos[0]!.y > puntos[1]!.y)
  assert.ok(puntos[2]!.y < puntos[1]!.y)
})

test('trazoSuavizado: vacío sin puntos suficientes; con dos o más pasa por cada punto', () => {
  assert.equal(trazoSuavizado([]), '')
  assert.equal(trazoSuavizado([{ x: 1, y: 2 }]), '')
  const puntos = [
    { x: 0, y: 10 },
    { x: 50, y: 40 },
    { x: 100, y: 5 },
  ]
  const d = trazoSuavizado(puntos)
  assert.ok(d.startsWith('M 0.0 10.0'))
  assert.equal((d.match(/ C /g) ?? []).length, 2)
  assert.ok(d.endsWith('100.0 5.0'))
})

// Lee el trazo "M x y C c1x c1y c2x c2y x y ..." y devuelve cada segmento con sus 4 puntos.
function segmentosDeTrazo(d: string): { p0: number[]; c1: number[]; c2: number[]; p3: number[] }[] {
  const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
  const inicio = [nums[0]!, nums[1]!]
  const segmentos = []
  let previo = inicio
  for (let k = 2; k + 5 < nums.length; k += 6) {
    const c1 = [nums[k]!, nums[k + 1]!]
    const c2 = [nums[k + 2]!, nums[k + 3]!]
    const p3 = [nums[k + 4]!, nums[k + 5]!]
    segmentos.push({ p0: previo, c1, c2, p3 })
    previo = p3
  }
  return segmentos
}

const bezierY = (s: { p0: number[]; c1: number[]; c2: number[]; p3: number[] }, t: number) => {
  const u = 1 - t
  return u * u * u * s.p0[1]! + 3 * u * u * t * s.c1[1]! + 3 * u * t * t * s.c2[1]! + t * t * t * s.p3[1]!
}

test('trazoSuavizado: los controles y el trazo quedan dentro del rango Y de cada segmento', () => {
  const casos: { nombre: string; ys: number[] }[] = [
    { nombre: 'positivos con máximo local', ys: [100, 900, 150, 800, 120] },
    { nombre: 'negativos con mínimo local', ys: [-100, -900, -150, -800, -120] },
    { nombre: 'cruce por cero con extremos', ys: [-500, 0, 700, -200, 50] },
    { nombre: 'escalones bruscos', ys: [0, 1000, 0, 1000, 0] },
  ]
  for (const { nombre, ys } of casos) {
    const puntos = ys.map((y, i) => ({ x: i * 100, y }))
    const segmentos = segmentosDeTrazo(trazoSuavizado(puntos))
    assert.equal(segmentos.length, ys.length - 1, nombre)
    segmentos.forEach((s, i) => {
      const minY = Math.min(puntos[i]!.y, puntos[i + 1]!.y)
      const maxY = Math.max(puntos[i]!.y, puntos[i + 1]!.y)
      // Tolerancia de 0.05 por el redondeo a un decimal del trazo.
      for (const y of [s.c1[1]!, s.c2[1]!]) {
        assert.ok(y >= minY - 0.05 && y <= maxY + 0.05, `${nombre}: control fuera de rango en segmento ${i}`)
      }
      for (let k = 0; k <= 50; k++) {
        const y = bezierY(s, k / 50)
        assert.ok(y >= minY - 0.05 && y <= maxY + 0.05, `${nombre}: trazo fuera de rango en segmento ${i}`)
      }
    })
  }
})

test('trazoSuavizado: sigue pasando por todos los puntos reales y conserva X', () => {
  const puntos = [
    { x: 0, y: -300 },
    { x: 80, y: 500 },
    { x: 160, y: -40 },
    { x: 240, y: 220 },
  ]
  const segmentos = segmentosDeTrazo(trazoSuavizado(puntos))
  assert.equal(segmentos[0]!.p0[0], 0)
  assert.equal(segmentos[0]!.p0[1], -300)
  segmentos.forEach((s, i) => {
    assert.equal(s.p3[0], puntos[i + 1]!.x)
    assert.equal(s.p3[1], puntos[i + 1]!.y)
  })
})

test('trazoArea: vacío con un punto; con varios cierra el área hasta la base', () => {
  assert.equal(trazoArea([{ x: 1, y: 2 }], 100), '')
  const area = trazoArea(
    [
      { x: 10, y: 20 },
      { x: 300, y: 30 },
    ],
    150,
  )
  assert.ok(area.endsWith('Z'))
  assert.ok(area.includes('L 300.0 150.0 L 10.0 150.0 Z'))
})

test('trazoArea: cierra en Y(0) real y no en el fondo del dominio con valores positivos', () => {
  const valores = [100, 0, 300]
  const dom = dominioValores(valores)
  assert.ok(dom.min < 0)
  const puntos = puntosCurva(valores, dim, dom)
  const baseY = escalaY(dom, dim)(0)
  const fondo = dim.alto - dim.padInf
  assert.notEqual(baseY, fondo)
  assert.equal(baseY, puntos[1]!.y)
  const area = trazoArea(puntos, baseY)
  const b = baseY.toFixed(1)
  assert.ok(area.endsWith(`L ${puntos[2]!.x.toFixed(1)} ${b} L ${puntos[0]!.x.toFixed(1)} ${b} Z`))
  assert.ok(!area.includes(` ${fondo.toFixed(1)} `))
  assert.ok(!area.includes(` ${escalaY(dom, dim)(dom.min).toFixed(1)} `))
})

test('etiquetasVisibles: sin meses no muestra nada; pocos meses muestran todos', () => {
  assert.deepEqual(etiquetasVisibles(0), [])
  assert.deepEqual(etiquetasVisibles(1), [0])
  assert.deepEqual(etiquetasVisibles(5), [0, 1, 2, 3, 4])
})

test('etiquetasVisibles: con muchos meses muestra pares y siempre la última', () => {
  assert.deepEqual(etiquetasVisibles(9), [0, 2, 4, 6, 8])
  assert.deepEqual(etiquetasVisibles(10), [0, 2, 4, 6, 9])
})

test('etiquetasVisibles(24): primera y última presentes, sin colisión 22/23 y separación >= 2', () => {
  const visibles = etiquetasVisibles(24)
  assert.equal(visibles[0], 0)
  assert.equal(visibles[visibles.length - 1], 23)
  assert.ok(!visibles.includes(22))
  const penultima = visibles[visibles.length - 2]!
  assert.ok(23 - penultima >= 2)
})

test('anclajEtiqueta: primera a la izquierda, última a la derecha, intermedias centradas', () => {
  assert.equal(anclajEtiqueta(0, 24), 'start')
  assert.equal(anclajEtiqueta(23, 24), 'end')
  assert.equal(anclajEtiqueta(12, 24), 'middle')
  assert.equal(anclajEtiqueta(0, 1), 'middle')
})

test('zonasCurva: un período ocupa todo el ancho útil', () => {
  const zonas = zonasCurva(1, dim)
  assert.deepEqual(zonas, [{ x0: dim.padIzq, x1: dim.ancho - dim.padDer }])
  assert.deepEqual(zonasCurva(0, dim), [])
})

test('zonasCurva: tres meses son contiguas, sin solapes y acotadas al área útil', () => {
  const zonas = zonasCurva(3, dim)
  assert.equal(zonas.length, 3)
  assert.equal(zonas[0]!.x0, dim.padIzq)
  assert.equal(zonas[2]!.x1, dim.ancho - dim.padDer)
  for (let i = 0; i < zonas.length - 1; i++) {
    assert.ok(Math.abs(zonas[i]!.x1 - zonas[i + 1]!.x0) < 1e-9)
    assert.ok(zonas[i]!.x1 <= zonas[i + 1]!.x0 + 1e-9)
  }
  for (const z of zonas) assert.ok(z.x0 < z.x1)
})

test('zonasCurva: veinticuatro meses en orden creciente, cada punto dentro de su zona', () => {
  const n = 24
  const zonas = zonasCurva(n, dim)
  const X = escalaX(n, dim)
  assert.equal(zonas.length, n)
  for (let i = 0; i < n; i++) {
    const z = zonas[i]!
    assert.ok(z.x0 <= X(i) + 1e-9 && X(i) <= z.x1 + 1e-9, `punto ${i} fuera de su zona`)
    if (i > 0) assert.ok(zonas[i - 1]!.x1 <= z.x0 + 1e-9)
  }
  assert.equal(zonas[0]!.x0, dim.padIzq)
  assert.equal(zonas[n - 1]!.x1, dim.ancho - dim.padDer)
})

test('alineacionTooltip: extremos a izquierda y derecha, interiores y único mes al centro', () => {
  assert.equal(alineacionTooltip(0, 5), 'izquierda')
  assert.equal(alineacionTooltip(4, 5), 'derecha')
  assert.equal(alineacionTooltip(2, 5), 'centro')
  assert.equal(alineacionTooltip(0, 2), 'izquierda')
  assert.equal(alineacionTooltip(1, 2), 'derecha')
  assert.equal(alineacionTooltip(0, 1), 'centro')
})
