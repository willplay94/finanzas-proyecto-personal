import assert from 'node:assert/strict'
import { test } from 'node:test'

import { aniosParaNuevoMes, evaluarMesNuevo, periodoYaExiste, sugerirMesNuevo } from './nuevo-mes.ts'

const hoy = new Date(2026, 11, 20) // 20 de diciembre de 2026

test('sin períodos sugiere el mes actual', () => {
  assert.deepEqual(sugerirMesNuevo([], hoy), { anio: 2026, mes: 12 })
})

test('sugiere el mes siguiente al período más reciente, sin importar el orden', () => {
  const ps = [{ anio: 2026, mes: 3 }, { anio: 2026, mes: 11 }, { anio: 2026, mes: 7 }]
  assert.deepEqual(sugerirMesNuevo(ps, hoy), { anio: 2026, mes: 12 })
})

test('tras diciembre salta a enero del año siguiente', () => {
  assert.deepEqual(sugerirMesNuevo([{ anio: 2026, mes: 12 }, { anio: 2026, mes: 11 }], hoy), { anio: 2027, mes: 1 })
})

test('el año pesa más que el mes al elegir el más reciente', () => {
  assert.deepEqual(sugerirMesNuevo([{ anio: 2027, mes: 1 }, { anio: 2026, mes: 12 }], hoy), { anio: 2027, mes: 2 })
})

test('periodoYaExiste distingue año y mes', () => {
  const ps = [{ anio: 2026, mes: 12 }]
  assert.equal(periodoYaExiste(ps, 2026, 12), true)
  assert.equal(periodoYaExiste(ps, 2025, 12), false)
  assert.equal(periodoYaExiste(ps, 2026, 11), false)
})

test('aniosParaNuevoMes incluye el sugerido aunque quede lejos, ordenado y sin repetir', () => {
  assert.deepEqual(aniosParaNuevoMes({ anio: 2026, mes: 1 }, hoy), [2025, 2026, 2027, 2028])
  assert.deepEqual(aniosParaNuevoMes({ anio: 2031, mes: 1 }, hoy), [2025, 2026, 2027, 2028, 2031])
})

// --- I3: mes anterior al último período u hueco ---

test('evaluarMesNuevo: el mes siguiente al último es normal', () => {
  const ps = [{ anio: 2026, mes: 12 }, { anio: 2026, mes: 11 }]
  assert.deepEqual(evaluarMesNuevo(ps, 2027, 1), { tipo: 'normal', ultimo: { anio: 2026, mes: 12 }, mesesSaltados: 0 })
})

test('evaluarMesNuevo: sin períodos no hay advertencia', () => {
  assert.deepEqual(evaluarMesNuevo([], 2026, 12), { tipo: 'normal', ultimo: null, mesesSaltados: 0 })
})

test('evaluarMesNuevo: un mes anterior al último período es «anterior» (cruza el año)', () => {
  const ps = [{ anio: 2026, mes: 12 }, { anio: 2026, mes: 10 }]
  assert.equal(evaluarMesNuevo(ps, 2026, 11).tipo, 'anterior')
  assert.deepEqual(evaluarMesNuevo(ps, 2026, 11).ultimo, { anio: 2026, mes: 12 })
  assert.equal(evaluarMesNuevo(ps, 2025, 12).tipo, 'anterior')
})

test('evaluarMesNuevo: saltar meses es «hueco» y cuenta los meses saltados', () => {
  const ps = [{ anio: 2026, mes: 11 }]
  assert.deepEqual(evaluarMesNuevo(ps, 2027, 2), { tipo: 'hueco', ultimo: { anio: 2026, mes: 11 }, mesesSaltados: 2 })
  assert.deepEqual(evaluarMesNuevo(ps, 2026, 12).tipo, 'normal')
})

test('evaluarMesNuevo: un mes que ya existe no es ni anterior ni hueco', () => {
  const ps = [{ anio: 2026, mes: 12 }, { anio: 2026, mes: 11 }]
  assert.equal(evaluarMesNuevo(ps, 2026, 11).tipo, 'normal')
})
