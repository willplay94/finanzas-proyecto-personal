import assert from 'node:assert/strict'
import { test } from 'node:test'

import { calcularPeriodo, nombreMesCorto } from './periodo.ts'

// Caracterizacion de calcularPeriodo() (legacy js/utils.js).
// Los ejemplos base salen de la documentacion historica del proyecto:
// gasto normal 20-feb -> feb; tarjeta 10-feb -> feb; tarjeta 20-feb -> mar.

test('sin tarjeta siempre es el mes de la fecha', () => {
  assert.deepEqual(calcularPeriodo('2026-02-20', false), { mes_periodo: 2, anio_periodo: 2026 })
  assert.deepEqual(calcularPeriodo('2026-02-01', false), { mes_periodo: 2, anio_periodo: 2026 })
})

test('con tarjeta en o antes del corte es el mismo mes', () => {
  assert.deepEqual(calcularPeriodo('2026-02-10', true), { mes_periodo: 2, anio_periodo: 2026 })
  assert.deepEqual(calcularPeriodo('2026-02-15', true), { mes_periodo: 2, anio_periodo: 2026 })
})

test('con tarjeta despues del corte es el mes siguiente', () => {
  assert.deepEqual(calcularPeriodo('2026-02-16', true), { mes_periodo: 3, anio_periodo: 2026 })
  assert.deepEqual(calcularPeriodo('2026-02-20', true), { mes_periodo: 3, anio_periodo: 2026 })
})

test('diciembre con tarjeta despues del corte pasa a enero del año siguiente', () => {
  assert.deepEqual(calcularPeriodo('2026-12-20', true), { mes_periodo: 1, anio_periodo: 2027 })
})

test('el dia de corte es configurable, no fijo', () => {
  // Corte dia 20: el 20 sigue en el mes, el 21 pasa.
  assert.deepEqual(calcularPeriodo('2026-02-20', true, 20), { mes_periodo: 2, anio_periodo: 2026 })
  assert.deepEqual(calcularPeriodo('2026-02-21', true, 20), { mes_periodo: 3, anio_periodo: 2026 })
  // Corte dia 5: el 10 de febrero ya pertenece a marzo.
  assert.deepEqual(calcularPeriodo('2026-02-10', true, 5), { mes_periodo: 3, anio_periodo: 2026 })
})

test('nombreMesCorto abrevia el mes y cae al numero si esta fuera de rango', () => {
  assert.equal(nombreMesCorto(1), 'ene')
  assert.equal(nombreMesCorto(12), 'dic')
  assert.equal(nombreMesCorto(0), '0')
  assert.equal(nombreMesCorto(13), '13')
})
