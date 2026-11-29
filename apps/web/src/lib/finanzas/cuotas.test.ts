import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  avanzarCuotas,
  calcularCuotaRevertida,
  montoPorCuota,
  parsearCuotas,
} from './cuotas.ts'

// Caracterizacion de parsearCuotas() y reglas de cuotas del legacy
// (js/utils.js, js/periodos.js, js/gastos.js).

test('parsea el formato actual/total', () => {
  assert.deepEqual(parsearCuotas('2/6'), { actual: 2, total: 6 })
  assert.deepEqual(parsearCuotas(' 1/12 '), { actual: 1, total: 12 })
})

test('rechaza vacios y formatos invalidos', () => {
  assert.equal(parsearCuotas(null), null)
  assert.equal(parsearCuotas(''), null)
  assert.equal(parsearCuotas('6'), null)
  assert.equal(parsearCuotas('a/b'), null)
  assert.equal(parsearCuotas('0/6'), null)
  assert.equal(parsearCuotas('1/0'), null)
  assert.equal(parsearCuotas('1.5/6'), null)
})

test('acepta actual mayor que total, como el legacy (cuota completada)', () => {
  assert.deepEqual(parsearCuotas('7/6'), { actual: 7, total: 6 })
})

test('al duplicar el mes la cuota avanza en 1', () => {
  assert.equal(avanzarCuotas('2/6'), '3/6')
  assert.equal(avanzarCuotas(null), null)
  assert.equal(avanzarCuotas('sin cuotas'), 'sin cuotas')
})

test('reversion: sin otros gastos retrocede en 1 sin bajar de 0', () => {
  assert.equal(calcularCuotaRevertida({ actual: 3, total: 6 }, []), '2/6')
  assert.equal(calcularCuotaRevertida({ actual: 1, total: 6 }, []), '0/6')
})

test('reversion: con otros del mismo total toma el mayor actual restante', () => {
  assert.equal(calcularCuotaRevertida({ actual: 4, total: 6 }, ['1/6', '2/6', '5/12']), '2/6')
  // Totales distintos no cuentan; textos no parseables se ignoran.
  assert.equal(calcularCuotaRevertida({ actual: 4, total: 6 }, ['x', '3/12']), '3/6')
})

test('el monto guardado es por cuota solo cuando total > 1', () => {
  assert.equal(montoPorCuota(600000, { actual: 1, total: 6 }), 100000)
  assert.equal(montoPorCuota(100000, { actual: 1, total: 3 }), 33333)
  assert.equal(montoPorCuota(600000, { actual: 1, total: 1 }), 600000)
  assert.equal(montoPorCuota(0, { actual: 1, total: 6 }), 0)
})
