import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  calcularDeudas,
  costoAnualSuscripcion,
  deudaPorTarjeta,
  esSuscripcion,
  resumenDeuda,
  suscripcionesDe,
  type DeudaCalculada,
  type GastoConCuotas,
} from './deuda.ts'
import type { GastoFijoConfig } from './tipos.ts'

// La regla de ocultar deudas N/N (opcion B, 2026-11-22) se revirtio por
// decision del usuario el 2026-12-22: ya no hay pruebas de ese comportamiento.

const registro = (extra: Partial<GastoFijoConfig>): GastoFijoConfig => ({
  id: 'cfg',
  nombre: 'Registro',
  monto: 0,
  tipo_de_gasto: 'Otros',
  gastos_con_tarjeta: null,
  cuotas: null,
  prioridad: 'Media',
  ...extra,
})

let seq = 0
const fila = (
  nombre: string,
  cuotas: string | null,
  pagada: boolean,
  monto: number,
  anio = 2026,
  mes = 1,
  extra: Partial<GastoConCuotas> = {},
): GastoConCuotas => ({
  id: `g${++seq}`,
  nombre,
  monto,
  cuotas,
  recaudado_pagado: pagada,
  anio_periodo: anio,
  mes_periodo: mes,
  ...extra,
})

// Invariante N x k = pagadas + sinPagar + porGenerar + sinRegistro.
function invariante(d: DeudaCalculada): void {
  assert.equal(d.total * d.compras, d.pagadas + d.sinPagar.length + d.porGenerar + d.sinRegistro)
}

test('suscripcion se reconoce por categorias protegidas sin distinguir caso', () => {
  assert.equal(esSuscripcion('Suscripciones'), true)
  assert.equal(esSuscripcion('  SUSCRIPCIÓN '), true)
  assert.equal(esSuscripcion('suscripcion'), true)
  assert.equal(esSuscripcion('Subscripciones'), true)
  assert.equal(esSuscripcion('Servicios'), false)
  assert.equal(esSuscripcion(null), false)
  assert.equal(costoAnualSuscripcion(44900), 538800)
})

test('pagado es la suma real de montos distintos, no n x cuota', () => {
  const [d] = calcularDeudas(
    [
      fila('Equipo', '1/4', true, 100, 2026, 1),
      fila('Equipo', '2/4', true, 150, 2026, 2),
      fila('Equipo', '3/4', true, 90, 2026, 3),
      fila('Equipo', '4/4', false, 200, 2026, 4),
    ],
    [],
  )
  assert.ok(d)
  assert.equal(d.pagadas, 3)
  assert.equal(d.pagado, 340)
  assert.equal(d.pendiente, 200)
  invariante(d)
})

// Ajuste 2026-12-22 (regla L = ultima pagada): sin ninguna marcada, las cuotas
// anteriores a la primera fila (1..4) cuentan como pagadas; antes eran sinRegistro 4.
test('5/6 y 6/6 sin pagar con plantilla en 6/6: visible, sin por generar', () => {
  const [d, ...otras] = calcularDeudas(
    [fila('Moto', '5/6', false, 100, 2026, 5), fila('Moto', '6/6', false, 120, 2026, 6)],
    [registro({ nombre: 'Moto', cuotas: '6/6', monto: 120 })],
  )
  assert.equal(otras.length, 0)
  assert.ok(d)
  assert.equal(d.pendiente, 220)
  assert.equal(d.porGenerar, 0)
  assert.equal(d.pagadas, 4)
  assert.equal(d.pagadasSinFila, 4)
  // Plantilla 6/6 no viva y unica de la clave: sirve para el estimado (4 x 120).
  assert.equal(d.pagadoEstimado, 480)
  assert.equal(d.sinRegistro, 0)
  assert.deepEqual(d.sinPagar.map((c) => c.n), [5, 6])
  invariante(d)
})

test('1/2 y 2/2 sin pagar: visible', () => {
  const r = calcularDeudas([fila('Lavadora', '1/2', false, 50), fila('Lavadora', '2/2', false, 50, 2026, 2)], [])
  assert.equal(r.length, 1)
  assert.equal(r[0]?.pendiente, 100)
  invariante(r[0]!)
})

test('ultima cuota sin pagar y plantilla borrada: visible; pagada: ya no', () => {
  const sinPagar = calcularDeudas([fila('Sofa', '6/6', false, 70)], [])
  assert.equal(sinPagar.length, 1)
  const pagada = calcularDeudas([fila('Sofa', '6/6', true, 70)], [])
  assert.equal(pagada.length, 0)
})

test('cadena 1-3/6 pagada y sin plantilla: no visible (antizombi)', () => {
  const r = calcularDeudas(
    [fila('Zombi', '1/6', true, 10, 2026, 1), fila('Zombi', '2/6', true, 10, 2026, 2), fila('Zombi', '3/6', true, 10, 2026, 3)],
    [],
  )
  assert.deepEqual(r, [])
})

// Ajuste 2026-12-22: las cuotas 1 y 2 anteriores a la fila marcada 3/6 cuentan
// como pagadas sin fila (estimadas con la plantilla), ya no como sinRegistro.
test('deuda iniciada en 3/6: 2 pagadas sin fila y por generar 3 desde la plantilla', () => {
  const [d] = calcularDeudas(
    [fila('Tablet', '3/6', true, 100)],
    [registro({ nombre: 'Tablet', cuotas: '3/6', monto: 110 })],
  )
  assert.ok(d)
  assert.equal(d.pagadas, 3)
  assert.equal(d.pagadasSinFila, 2)
  assert.equal(d.pagadoEstimado, 220)
  assert.equal(d.pagado, 100)
  assert.equal(d.sinRegistro, 0)
  assert.equal(d.porGenerar, 3)
  assert.equal(d.pendienteFuturo, 330)
  assert.equal(d.pendiente, 330)
  assert.equal(d.montoCuota, 110)
  invariante(d)
})

// Con la regla L el hueco 3 (posterior a L=2) sigue siendo sinRegistro 1.
test('fila intermedia borrada (1, 2 y 4 de 6 con plantilla 4/6): sinRegistro 1', () => {
  const [d] = calcularDeudas(
    [fila('Reloj', '1/6', true, 10, 2026, 1), fila('Reloj', '2/6', true, 10, 2026, 2), fila('Reloj', '4/6', false, 10, 2026, 4)],
    [registro({ nombre: 'Reloj', cuotas: '4/6', monto: 10 })],
  )
  assert.ok(d)
  assert.equal(d.pagadas, 2)
  assert.equal(d.sinRegistro, 1)
  assert.equal(d.porGenerar, 2)
  invariante(d)
})

test('gemelas: dos filas 1/3 y dos plantillas 1/3 del mismo nombre dan k=2', () => {
  const [d, ...otras] = calcularDeudas(
    [fila('Gafas', '1/3', true, 100), fila('Gafas', '1/3', false, 100)],
    [registro({ id: 'a', nombre: 'Gafas', cuotas: '1/3', monto: 100 }), registro({ id: 'b', nombre: 'Gafas', cuotas: '1/3', monto: 100 })],
  )
  assert.equal(otras.length, 0)
  assert.ok(d)
  assert.equal(d.compras, 2)
  assert.equal(d.pagado, 100)
  assert.equal(d.pendienteGenerado, 100)
  assert.equal(d.porGenerar, 4)
  assert.equal(d.pendienteFuturo, 400)
  assert.equal(d.pendiente, 500)
  assert.equal(d.sinRegistro, 0)
  invariante(d)
})

test('mismo nombre con totales distintos: dos grupos', () => {
  const r = calcularDeudas([fila('Bici', '1/3', false, 10), fila('Bici', '1/6', false, 20)], [])
  assert.equal(r.length, 2)
  assert.deepEqual(r.map((d) => d.total).sort(), [3, 6])
})

test('mayusculas y espacios en el nombre: un solo grupo, con el nombre mas reciente', () => {
  const r = calcularDeudas(
    [fila(' Nevera ', '1/3', true, 10, 2026, 1), fila('NEVERA', '2/3', false, 10, 2026, 2)],
    [],
  )
  assert.equal(r.length, 1)
  assert.equal(r[0]?.nombre, 'NEVERA')
})

test('ignora filas con gasto_anual_id o cuotas no parseables', () => {
  const r = calcularDeudas(
    [
      fila('Anual', '1/2', false, 10, 2026, 1, { gasto_anual_id: 'plan1' }),
      fila('Raro', 'abc', false, 10),
      fila('Nulo', null, false, 10),
      fila('Cero', '0/3', false, 10),
    ],
    [],
  )
  assert.deepEqual(r, [])
})

test('plantilla viva sin filas: grupo visible con por generar', () => {
  const [d] = calcularDeudas([], [registro({ nombre: 'Nueva', cuotas: '1/4', monto: 50 })])
  assert.ok(d)
  assert.equal(d.porGenerar, 3)
  assert.equal(d.pendiente, 150)
  // Ajuste 2026-12-22: la cuota ya generada (1) cuenta como pagada sin fila.
  assert.equal(d.pagadas, 1)
  assert.equal(d.pagadasSinFila, 1)
  assert.equal(d.pagadoEstimado, 50)
  assert.equal(d.sinRegistro, 0)
  invariante(d)
})

test('plantilla completada (6/6) sin filas sin pagar no crea deuda', () => {
  assert.deepEqual(calcularDeudas([], [registro({ nombre: 'Vieja', cuotas: '6/6', monto: 50 })]), [])
})

test('mas filas y cuotas por generar que N x k: sinRegistro se recorta a 0', () => {
  // 2 filas + 1 por generar = 3 > N x k = 2: el calculo daria -1; no se inventa dinero.
  const [d] = calcularDeudas(
    [fila('Dup', '1/2', false, 10), fila('Dup', '2/2', false, 10)],
    [registro({ nombre: 'Dup', cuotas: '1/2', monto: 10 })],
  )
  assert.ok(d)
  assert.equal(d.sinRegistro, 0)
  assert.equal(d.pendiente, 30)
})

test('suscripcion con cuotas aparece en suscripciones y en deudas', () => {
  const config = registro({ id: 's1', nombre: 'Plan', monto: 30000, tipo_de_gasto: 'Suscripciones', cuotas: '1/3' })
  assert.deepEqual(suscripcionesDe([config, registro({ id: 'x' })]).map((s) => s.id), ['s1'])
  const deudas = calcularDeudas([], [config])
  assert.equal(deudas.length, 1)
})

test('resumen: cantidad y pendiente de deudas, y suscripciones sin cambios', () => {
  const deudas = calcularDeudas(
    [fila('A', '1/2', false, 100), fila('B', '3/3', true, 999)],
    [registro({ nombre: 'C', cuotas: '1/3', monto: 10 })],
  )
  const suscripciones = [
    registro({ id: '3', monto: 44900, tipo_de_gasto: 'Suscripciones' }),
    registro({ id: '4', monto: 21900, tipo_de_gasto: 'Suscripciones' }),
  ]
  assert.deepEqual(resumenDeuda(deudas, suscripciones), {
    cantidadDeudas: 2,
    pendienteDeudas: 120,
    cuotasDelMes: 110,
    cantidadSuscripciones: 2,
    mensualSuscripciones: 66800,
    anualSuscripciones: 801600,
  })
})

test('compra renovada: 6/6 pagadas mas una nueva 1/6 con plantilla viva', () => {
  const filas = [1, 2, 3, 4, 5, 6].map((n) => fila('Tarjeta X', `${n}/6`, true, 1000, 2026, n))
  filas.push(fila('Tarjeta X', '1/6', true, 1000, 2026, 12))
  const [d] = calcularDeudas(filas, [registro({ nombre: 'tarjeta x', cuotas: '1/6', monto: 1000 })])
  assert.ok(d)
  assert.equal(d.compras, 2)
  assert.equal(d.pagadas, 7)
  assert.equal(d.porGenerar, 5)
  assert.equal(d.sinRegistro, 0)
  invariante(d)
})

test('monto como texto numerico se suma y el no numerico cuenta 0', () => {
  const filas = [
    fila('Texto', '1/3', true, 0, 2026, 1, { monto: '12345.00' }),
    fila('Texto', '2/3', true, 0, 2026, 2, { monto: 'abc' }),
    fila('Texto', '3/3', false, 0, 2026, 3, { monto: '500.50' }),
  ]
  const [d] = calcularDeudas(filas, [])
  assert.ok(d)
  assert.equal(d.pagado, 12345)
  assert.equal(d.pendienteGenerado, 500.5)
})

test('montos distintos por fila: pagado es la suma real y montoCuota sale de la plantilla', () => {
  const filas = [
    fila('Variable', '1/4', true, 395000, 2026, 1),
    fila('Variable', '2/4', true, 364984, 2026, 2),
    fila('Variable', '3/4', true, 350000, 2026, 3),
  ]
  const [d] = calcularDeudas(filas, [registro({ nombre: 'Variable', cuotas: '3/4', monto: 350000 })])
  assert.ok(d)
  assert.equal(d.pagado, 395000 + 364984 + 350000)
  assert.equal(d.montoCuota, 350000)
  assert.equal(d.porGenerar, 1)
})

test('varias compras: montoCuota suma las plantillas vivas; sin plantillas suma las filas del mes mas reciente', () => {
  const vivas = [
    registro({ id: 'a', nombre: 'Doble', cuotas: '1/6', monto: 180000 }),
    registro({ id: 'b', nombre: 'Doble', cuotas: '1/6', monto: 200000 }),
  ]
  const [conVivas] = calcularDeudas([], vivas)
  assert.ok(conVivas)
  assert.equal(conVivas.compras, 2)
  assert.equal(conVivas.montoCuota, 380000)

  const filas = [
    fila('Doble', '1/6', false, 100, 2026, 1),
    fila('Doble', '1/6', false, 110, 2026, 1),
    fila('Doble', '2/6', false, 180000, 2026, 2),
    fila('Doble', '2/6', false, 200000, 2026, 2),
  ]
  const [sinVivas] = calcularDeudas(filas, [])
  assert.ok(sinVivas)
  assert.equal(sinVivas.compras, 2)
  assert.equal(sinVivas.montoCuota, 380000)
})

// RIESGO CONOCIDO, pendiente de decision del usuario: con la plantilla atrasada
// (3/6) y filas 4/6 y 5/6 ya generadas sin pagar, se cuentan cuotas por generar
// de mas (3) y sinRegistro queda en 0. Se fija el comportamiento aprobado
// actual; no es una afirmacion de que sea lo ideal.
test('plantilla atrasada con filas 4/6 y 5/6 sin pagar: comportamiento actual aprobado', () => {
  const filas = [
    fila('Atrasada', '1/6', true, 100, 2026, 1),
    fila('Atrasada', '2/6', true, 100, 2026, 2),
    fila('Atrasada', '3/6', true, 100, 2026, 3),
    fila('Atrasada', '4/6', false, 100, 2026, 4),
    fila('Atrasada', '5/6', false, 100, 2026, 5),
  ]
  const [d] = calcularDeudas(filas, [registro({ nombre: 'Atrasada', cuotas: '3/6', monto: 100 })])
  assert.ok(d)
  assert.equal(d.porGenerar, 3)
  assert.equal(d.sinRegistro, 0)
  assert.equal(d.sinPagar.length, 2)
})

// Casos de la regla L (ultima cuota marcada) con las formas reales de las cadenas.
const cadena = (
  nombre: string,
  total: number,
  desde: number,
  hasta: number,
  marcadasHasta: number,
  mesInicial = 3,
  monto = 100,
): GastoConCuotas[] => {
  const r: GastoConCuotas[] = []
  for (let n = desde; n <= hasta; n++) {
    const idx = mesInicial - 1 + (n - desde)
    r.push(fila(nombre, `${n}/${total}`, n <= marcadasHasta, monto + n, 2026 + Math.floor(idx / 12), (idx % 12) + 1))
  }
  return r
}

test('cadena 24 desde 9/24 con 9..17 marcadas y 18 sin marcar: 17 de 24', () => {
  const filas = cadena('Arancel', 24, 9, 18, 17)
  const [d] = calcularDeudas(filas, [registro({ nombre: 'Arancel', cuotas: '18/24', monto: 50 })])
  assert.ok(d)
  assert.equal(d.pagadas, 17)
  assert.equal(d.pagadasSinFila, 8)
  assert.equal(d.pagadoEstimado, 8 * 50)
  assert.equal(d.pagado, [9, 10, 11, 12, 13, 14, 15, 16, 17].reduce((s, n) => s + 100 + n, 0))
  assert.deepEqual(d.sinPagar.map((c) => c.n), [18])
  assert.equal(d.porGenerar, 6)
  assert.equal(d.sinRegistro, 0)
  assert.equal(d.porcentaje, (17 / 24) * 100)
  invariante(d)
})

test('cadena 24: una fila intermedia sin marcar (<= L) cuenta como pagada y su monto entra', () => {
  const filas = cadena('Arancel', 24, 9, 18, 17).filter((f) => f.cuotas !== '12/24')
  filas.push(fila('Arancel', '12/24', false, 777, 2026, 6))
  const [d] = calcularDeudas(filas, [registro({ nombre: 'Arancel', cuotas: '18/24', monto: 50 })])
  assert.ok(d)
  assert.equal(d.pagadas, 17)
  assert.equal(d.pagadasSinFila, 8)
  assert.deepEqual(d.sinPagar.map((c) => c.n), [18])
  assert.equal(d.pagado, [9, 10, 11, 13, 14, 15, 16, 17].reduce((s, n) => s + 100 + n, 0) + 777)
})

test('cadena 18 desde 2/18 con 2 y 3 marcadas: 3 de 18', () => {
  const [d] = calcularDeudas(cadena('Equipo18', 18, 2, 4, 3), [registro({ nombre: 'Equipo18', cuotas: '4/18', monto: 60 })])
  assert.ok(d)
  assert.equal(d.pagadas, 3)
  assert.equal(d.pagadasSinFila, 1)
  assert.equal(d.pagadoEstimado, 60)
  assert.deepEqual(d.sinPagar.map((c) => c.n), [4])
  assert.equal(d.porGenerar, 14)
  assert.equal(d.sinRegistro, 0)
  invariante(d)
})

test('cadena 5 desde 2/5 sin plantilla viva: 3 de 5, pagado real y sin estimado', () => {
  const filas = [
    fila('Tarjeta5', '2/5', true, 395000, 2026, 10),
    fila('Tarjeta5', '3/5', true, 364984, 2026, 11),
    fila('Tarjeta5', '4/5', false, 350000, 2026, 12),
    fila('Tarjeta5', '5/5', false, 350000, 2027, 1),
  ]
  const [d] = calcularDeudas(filas, [registro({ nombre: 'Tarjeta5', cuotas: '5/5', monto: 350000 })])
  assert.ok(d)
  assert.equal(d.pagadas, 3)
  assert.equal(d.pagado, 395000 + 364984)
  assert.equal(d.pagadasSinFila, 1)
  // La plantilla 5/5 no esta viva, pero es la unica de la clave: estimado 1 x 350000.
  assert.equal(d.pagadoEstimado, 350000)
  assert.deepEqual(d.sinPagar.map((c) => c.n), [4, 5])
  assert.equal(d.porGenerar, 0)
  assert.equal(d.sinRegistro, 0)
  invariante(d)
})

test('cadena 6 desde 2/6 sin ninguna marcada y plantilla 3/6: 1 de 6', () => {
  const filas = [fila('Prestamo', '2/6', false, 100, 2026, 11), fila('Prestamo', '3/6', false, 100, 2026, 12)]
  const [d] = calcularDeudas(filas, [registro({ nombre: 'Prestamo', cuotas: '3/6', monto: 100 })])
  assert.ok(d)
  assert.equal(d.pagadas, 1)
  assert.equal(d.pagadasSinFila, 1)
  assert.equal(d.pagado, 0)
  assert.equal(d.sinPagar.length, 2)
  assert.equal(d.porGenerar, 3)
  assert.equal(d.sinRegistro, 0)
  invariante(d)
})

test('cadena 6 con 5/6 y 6/6 sin marcar y ninguna marcada: 4 de 6; con 4/6 marcada tambien 4', () => {
  const sin = [fila('Lola', '5/6', false, 100, 2026, 12), fila('Lola', '6/6', false, 100, 2027, 1)]
  const [a] = calcularDeudas(sin, [])
  assert.ok(a)
  assert.equal(a.pagadas, 4)
  assert.equal(a.pagadasSinFila, 4)
  assert.equal(a.pagadoEstimado, null)
  const [b] = calcularDeudas([fila('Lola', '4/6', true, 90, 2026, 11), ...sin], [])
  assert.ok(b)
  assert.equal(b.pagadas, 4)
  assert.equal(b.pagadasSinFila, 3)
  assert.equal(b.pagado, 90)
  invariante(a)
  invariante(b)
})

test('cadena 2 con 1/2 y 2/2 sin marcar: 0 de 2', () => {
  const [d] = calcularDeudas([fila('Aruma', '1/2', false, 50, 2026, 12), fila('Aruma', '2/2', false, 50, 2027, 1)], [])
  assert.ok(d)
  assert.equal(d.pagadas, 0)
  assert.equal(d.pagadasSinFila, 0)
  assert.equal(d.pagado, 0)
  assert.equal(d.sinPagar.length, 2)
  invariante(d)
})

test('cadena 4 con 1..3 marcadas y 4 sin marcar: 3 de 4', () => {
  const [d] = calcularDeudas(cadena('Cuatro', 4, 1, 4, 3, 9), [])
  assert.ok(d)
  assert.equal(d.pagadas, 3)
  assert.equal(d.pagadasSinFila, 0)
  assert.deepEqual(d.sinPagar.map((c) => c.n), [4])
  invariante(d)
})

test('solo plantilla viva 3/6 sin filas: 3 pagadas sin fila, estimado y 3 por generar', () => {
  const [d] = calcularDeudas([], [registro({ nombre: 'Solo', cuotas: '3/6', monto: 40 })])
  assert.ok(d)
  assert.equal(d.pagadas, 3)
  assert.equal(d.pagadasSinFila, 3)
  assert.equal(d.pagadoEstimado, 120)
  assert.equal(d.pagado, 0)
  assert.equal(d.porGenerar, 3)
  assert.equal(d.cuotaEnCurso, null)
  invariante(d)
})

// compras > 1 conserva la regla de filas marcadas: "ultima pagada" mezclaria cadenas.
test('compras > 1: pagadas son las filas marcadas, sin cuotas pagadas sin fila ni estimado', () => {
  const [d] = calcularDeudas(
    [fila('Gemela', '2/3', true, 100), fila('Gemela', '2/3', false, 100, 2026, 2), fila('Gemela', '1/3', false, 100, 2026, 3)],
    [registro({ id: 'a', nombre: 'Gemela', cuotas: '2/3', monto: 100 })],
  )
  assert.ok(d)
  assert.equal(d.compras, 2)
  assert.equal(d.pagadas, 1)
  assert.equal(d.pagadasSinFila, 0)
  assert.equal(d.pagadoEstimado, null)
  assert.equal(d.sinPagar.length, 2)
  invariante(d)
})

test('dos plantillas no vivas de la misma clave: estimado ambiguo, null', () => {
  const filas = [fila('Dos', '2/5', true, 100, 2026, 10), fila('Dos', '4/5', false, 100, 2026, 12)]
  const [d] = calcularDeudas(filas, [
    registro({ id: 'a', nombre: 'Dos', cuotas: '5/5', monto: 100 }),
    registro({ id: 'b', nombre: 'Dos', cuotas: '5/5', monto: 200 }),
  ])
  assert.ok(d)
  assert.equal(d.pagadasSinFila, 1)
  assert.equal(d.pagadoEstimado, null)
})

test('plantilla no viva sola no crea grupo ni deuda', () => {
  assert.deepEqual(calcularDeudas([], [registro({ nombre: 'Muerta', cuotas: '5/5', monto: 100 })]), [])
})

// RIESGO CONOCIDO: una fila marcada anomala con n alto (20/24) fija L = 20 y
// hace que las filas 10..12 sin marcar cuenten como pagadas. Se fija el
// comportamiento; la tarjeta avisa con "sin marcar" (sinMarcarComoPagadas).
test('fila marcada anomala 20/24 con 10..12 sin marcar: L = 20 y 3 sin marcar', () => {
  const filas = [
    fila('Anomala', '10/24', false, 100, 2026, 1),
    fila('Anomala', '11/24', false, 100, 2026, 2),
    fila('Anomala', '12/24', false, 100, 2026, 3),
    fila('Anomala', '20/24', true, 100, 2026, 4),
    fila('Anomala', '21/24', false, 100, 2026, 5),
  ]
  const [d] = calcularDeudas(filas, [])
  assert.ok(d)
  assert.equal(d.pagadas, 20)
  assert.equal(d.sinMarcarComoPagadas, 3)
  assert.equal(d.pagadasSinFila, 16)
  assert.deepEqual(d.sinPagar.map((c) => c.n), [21])
  invariante(d)
})

// RIESGO CONOCIDO: cuota 7/6 marcada (dato corrupto) fija L = 7 > total; se fija
// que el porcentaje no pasa de 100 y que sinRegistro nunca es negativo.
test('cuota 7/6 marcada: porcentaje <= 100 y sinRegistro 0', () => {
  const [d] = calcularDeudas(
    [fila('Excede', '7/6', true, 100)],
    [registro({ nombre: 'Excede', cuotas: '3/6', monto: 100 })],
  )
  assert.ok(d)
  assert.equal(d.pagadas, 7)
  assert.ok(d.porcentaje <= 100)
  assert.equal(d.sinRegistro, 0)
})

test('resumenDeuda: fila n <= L sin marcar no entra en pendienteDeudas y se cuenta sin marcar', () => {
  const filas = [
    fila('Resumen', '1/3', false, 100, 2026, 1),
    fila('Resumen', '2/3', true, 100, 2026, 2),
    fila('Resumen', '3/3', false, 100, 2026, 3),
  ]
  const deudas = calcularDeudas(filas, [])
  const [d] = deudas
  assert.ok(d)
  assert.equal(d.sinMarcarComoPagadas, 1)
  assert.deepEqual(d.sinPagar.map((c) => c.n), [3])
  assert.equal(resumenDeuda(deudas, []).pendienteDeudas, 100)
})

test('cuotaEnCurso con compras > 1 (renovada): la fila mas reciente', () => {
  const [d] = calcularDeudas(
    [fila('Renovada', '2/3', true, 100, 2026, 1), fila('Renovada', '2/3', false, 100, 2026, 2), fila('Renovada', '1/3', false, 100, 2026, 3)],
    [],
  )
  assert.ok(d)
  assert.equal(d.compras, 2)
  assert.equal(d.sinMarcarComoPagadas, 0)
  assert.deepEqual(d.cuotaEnCurso, { n: 1, total: 3, anio: 2026, mes: 3 })
})

test('cuotaEnCurso: mes mas reciente, empate por mes gana el mayor n; null sin filas', () => {
  const [d] = calcularDeudas(
    [
      fila('Curso', '1/6', true, 10, 2026, 12),
      fila('Curso', '3/6', false, 10, 2027, 1),
      fila('Curso', '2/6', true, 10, 2027, 1),
    ],
    [],
  )
  assert.ok(d)
  assert.deepEqual(d.cuotaEnCurso, { n: 3, total: 6, anio: 2027, mes: 1 })
  const [v] = calcularDeudas([], [registro({ nombre: 'Curso2', cuotas: '1/3', monto: 5 })])
  assert.equal(v?.cuotaEnCurso, null)
})

// Sustituye a las pruebas de deudaTotal (retirado: la tarjeta "Deuda total" muestra solo el pendiente).
test('resumenDeuda.pendienteDeudas: suma el pendiente de varias deudas', () => {
  const deudas = calcularDeudas(
    [
      fila('A', '1/3', true, 100, 2026, 1),
      fila('A', '2/3', false, 100, 2026, 2),
      fila('B', '1/2', true, 50, 2026, 1),
      fila('B', '2/2', false, 50, 2026, 2),
    ],
    [],
  )
  assert.equal(deudas.length, 2)
  assert.equal(resumenDeuda(deudas, []).pendienteDeudas, 100 + 50)
})

test('resumenDeuda.pendienteDeudas: cuotas pagadas sin fila no suman y las por generar si', () => {
  const deudas = calcularDeudas([], [registro({ nombre: 'Nueva', cuotas: '1/4', monto: 50 })])
  assert.equal(resumenDeuda(deudas, []).pendienteDeudas, 150)
})

test('resumenDeuda.pendienteDeudas: 0 sin deudas', () => {
  assert.equal(resumenDeuda([], []).pendienteDeudas, 0)
})

test('resumenDeuda.cuotasDelMes: suma la cuota mensual de varias deudas', () => {
  const deudas = calcularDeudas(
    [
      fila('A', '1/3', true, 100, 2026, 1),
      fila('A', '2/3', false, 100, 2026, 2),
      fila('B', '1/2', true, 50, 2026, 1),
      fila('B', '2/2', false, 50, 2026, 2),
    ],
    [],
  )
  assert.equal(deudas.length, 2)
  assert.equal(resumenDeuda(deudas, []).cuotasDelMes, deudas.reduce((s, d) => s + d.montoCuota, 0))
  assert.equal(resumenDeuda(deudas, []).cuotasDelMes, 150)
})

test('resumenDeuda.cuotasDelMes: una deuda con 2 compras aporta su cuota ya sumada', () => {
  const deudas = calcularDeudas(
    [
      fila('Tarjeta', '1/3', false, 100, 2026, 1),
      fila('Tarjeta', '1/3', false, 40, 2026, 1),
      fila('Otra', '1/2', false, 10, 2026, 1),
    ],
    [],
  )
  const tarjeta = deudas.find((d) => d.nombre === 'Tarjeta')
  assert.ok(tarjeta)
  assert.equal(tarjeta.montoCuota, 140)
  assert.equal(resumenDeuda(deudas, []).cuotasDelMes, deudas.reduce((s, d) => s + d.montoCuota, 0))
})

// Comportamiento fijado: sin plantilla viva, montoCuota es el monto de la ultima
// fila (la del mes mas reciente), aunque ese mes sea futuro o pasado respecto a hoy
// y este sin pagar; esa cuota entra tal cual en cuotasDelMes.
test('resumenDeuda.cuotasDelMes: sin plantilla viva usa la ultima fila sin pagar, de mes futuro o pasado', () => {
  const futuro = calcularDeudas(
    [fila('Futura', '1/3', true, 100, 2026, 1), fila('Futura', '2/3', false, 120, 2030, 6)],
    [],
  )
  const pasado = calcularDeudas(
    [fila('Pasada', '1/3', true, 80, 2020, 1), fila('Pasada', '2/3', false, 90, 2020, 2)],
    [],
  )
  assert.equal(futuro[0]?.montoCuota, 120)
  assert.equal(pasado[0]?.montoCuota, 90)
  assert.equal(resumenDeuda(futuro, []).cuotasDelMes, 120)
  assert.equal(resumenDeuda(pasado, []).cuotasDelMes, 90)
  assert.equal(resumenDeuda([...futuro, ...pasado], []).cuotasDelMes, 210)
})

test('resumenDeuda.cuotasDelMes: deuda con 2 compras y 2 plantillas vivas aporta la suma de vivas', () => {
  const deudas = calcularDeudas(
    [],
    [
      registro({ id: 'a', nombre: 'Doble', cuotas: '1/6', monto: 180000 }),
      registro({ id: 'b', nombre: 'Doble', cuotas: '1/6', monto: 200000 }),
    ],
  )
  assert.equal(deudas.length, 1)
  assert.equal(deudas[0]?.compras, 2)
  assert.equal(deudas[0]?.montoCuota, 380000)
  assert.equal(resumenDeuda(deudas, []).cuotasDelMes, 380000)
})

test('resumenDeuda.cuotasDelMes: 0 sin deudas', () => {
  assert.equal(resumenDeuda([], []).cuotasDelMes, 0)
})

// Deuda minima para probar la agrupacion por tarjeta.
const deudaTarjeta = (
  tarjeta: string | null | undefined,
  pendiente: number,
  compras = 1,
): DeudaCalculada => ({
  clave: `d${++seq}`,
  nombre: `Deuda ${seq}`,
  total: 6,
  compras,
  pagadas: 0,
  pagado: 0,
  pagadasSinFila: 0,
  sinMarcarComoPagadas: 0,
  pagadoEstimado: null,
  cuotaEnCurso: null,
  sinPagar: [],
  pendienteGenerado: pendiente,
  porGenerar: 0,
  pendienteFuturo: 0,
  pendiente,
  sinRegistro: 0,
  montoCuota: 0,
  tarjeta: tarjeta as string | null,
  categoria: null,
  porcentaje: 0,
})

test('deudaPorTarjeta agrupa por nombre sin distinguir mayusculas ni espacios', () => {
  const r = deudaPorTarjeta([
    deudaTarjeta('Visa', 100),
    deudaTarjeta('  visa ', 50),
    deudaTarjeta('VISA', 25),
  ])
  assert.equal(r.filas.length, 1)
  assert.deepEqual(r.filas[0], { clave: 'tarjeta:visa', nombre: 'Visa', esOtros: false, cantidad: 3, pendiente: 175 })
})

test('deudaPorTarjeta ordena por pendiente descendente y desempata por nombre', () => {
  const r = deudaPorTarjeta([
    deudaTarjeta('Zeta', 100),
    deudaTarjeta('Beta', 100),
    deudaTarjeta('Alfa', 300),
    deudaTarjeta('Ñandú', 10),
  ])
  assert.deepEqual(
    r.filas.map((f) => f.nombre),
    ['Alfa', 'Beta', 'Zeta', 'Ñandú'],
  )
})

test('deudaPorTarjeta manda null, vacio y espacios a Otros, siempre al final', () => {
  const r = deudaPorTarjeta([
    deudaTarjeta(null, 900),
    deudaTarjeta('', 100),
    deudaTarjeta('   ', 50),
    deudaTarjeta(undefined, 1),
    deudaTarjeta('Visa', 10),
  ])
  assert.equal(r.filas.length, 2)
  assert.equal(r.filas[0]?.nombre, 'Visa')
  assert.deepEqual(r.filas[1], { clave: 'otros', nombre: 'Otros', esOtros: true, cantidad: 4, pendiente: 1051 })
})

test('deudaPorTarjeta no fusiona una tarjeta llamada Otros con el grupo Otros', () => {
  const r = deudaPorTarjeta([deudaTarjeta('Otros', 500), deudaTarjeta(null, 20)])
  assert.equal(r.filas.length, 2)
  assert.deepEqual(r.filas[0], {
    clave: 'tarjeta:otros',
    nombre: 'Otros',
    esOtros: false,
    cantidad: 1,
    pendiente: 500,
  })
  assert.deepEqual(r.filas[1], {
    clave: 'otros',
    nombre: 'Otros',
    esOtros: true,
    cantidad: 1,
    pendiente: 20,
  })
  assert.notEqual(r.filas[0]?.clave, r.filas[1]?.clave)
})

test('deudaPorTarjeta sin deudas devuelve filas vacias y total 0', () => {
  assert.deepEqual(deudaPorTarjeta([]), { filas: [], total: 0 })
})

test('deudaPorTarjeta suma igual que resumenDeuda y cuenta deudas, no compras', () => {
  const deudas = [
    deudaTarjeta('Visa', 120, 2),
    deudaTarjeta('Master', 80),
    deudaTarjeta(null, 33),
  ]
  const r = deudaPorTarjeta(deudas)
  assert.equal(r.total, resumenDeuda(deudas, []).pendienteDeudas)
  assert.equal(r.total, 233)
  assert.equal(r.filas.find((f) => f.nombre === 'Visa')?.cantidad, 1)
})

// Origen de d.tarjeta en calcularDeudas. Limitacion conocida: toda la deuda
// pendiente se atribuye a una sola tarjeta, aunque las cuotas se hayan cargado
// en tarjetas distintas a lo largo del tiempo.
test('calcularDeudas: la tarjeta sale de la plantilla viva y, sin ella, de la ultima fila', () => {
  const [conViva] = calcularDeudas(
    [fila('Nevera', '1/4', false, 100, 2026, 1, { gastos_con_tarjeta: 'Tarjeta B' })],
    [registro({ nombre: 'Nevera', cuotas: '1/4', monto: 100, gastos_con_tarjeta: 'Tarjeta A' })],
  )
  assert.equal(conViva?.tarjeta, 'Tarjeta A')

  const [sinViva] = calcularDeudas(
    [
      fila('Horno', '1/3', false, 100, 2026, 1, { gastos_con_tarjeta: 'Tarjeta A' }),
      fila('Horno', '2/3', false, 100, 2026, 2, { gastos_con_tarjeta: 'Tarjeta B' }),
    ],
    [],
  )
  assert.equal(sinViva?.tarjeta, 'Tarjeta B')
})
