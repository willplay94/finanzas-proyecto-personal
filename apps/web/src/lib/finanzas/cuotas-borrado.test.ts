import assert from 'node:assert/strict'
import { test } from 'node:test'

import { admiteBorradoDeCuotas, planificarBorradoCuotas, type GastoBorrable } from './cuotas-borrado.ts'

const g = (id: string, nombre: string, cuotas: string | null, anio: number, mes: number, extra = {}): GastoBorrable => ({
  id, nombre, cuotas, anio_periodo: anio, mes_periodo: mes, ...extra,
})
const cfg = (id: string, nombre: string, cuotas: string | null) => ({ id, nombre, cuotas })

const elegido = g('g2', 'Celular', '2/6', 2026, 11)
const candidatos = [
  g('g1', 'Celular', '1/6', 2026, 10),
  elegido,
  g('g3', 'Celular', '3/6', 2026, 12),
  g('g4', 'Celular', '4/6', 2027, 1),
]

test('solo esta: borra únicamente ese gasto y no toca la configuración', () => {
  const plan = planificarBorradoCuotas(elegido, candidatos, [cfg('c1', 'Celular', '4/6')], 'solo_esta')
  assert.deepEqual(plan, { gastoIds: ['g2'], configIds: [], posteriores: 0, configsNoTocadas: 0, hayConfigDelNombre: false, ambiguo: false })
})

test('esta y siguientes: incluye los meses posteriores existentes y la configuración', () => {
  const plan = planificarBorradoCuotas(elegido, candidatos, [cfg('c1', 'Celular', '4/6')], 'esta_y_siguientes')
  assert.deepEqual(plan, { gastoIds: ['g2', 'g3', 'g4'], configIds: ['c1'], posteriores: 2, configsNoTocadas: 0, hayConfigDelNombre: true, ambiguo: false })
})

test('esta y siguientes: no toca meses anteriores', () => {
  const plan = planificarBorradoCuotas(elegido, candidatos, [], 'esta_y_siguientes')
  assert.ok(!plan.gastoIds.includes('g1'))
})

test('esta y siguientes: no toca otro gasto con el mismo nombre y distinto total de cuotas', () => {
  const otros = [...candidatos, g('x1', 'Celular', '5/12', 2027, 2), g('x2', 'Celular', null, 2027, 3)]
  const plan = planificarBorradoCuotas(elegido, otros, [cfg('c9', 'Celular', '5/12'), cfg('c8', 'Celular', null)], 'esta_y_siguientes')
  assert.deepEqual(plan.gastoIds, ['g2', 'g3', 'g4'])
  assert.deepEqual(plan.configIds, [])
})

test('esta y siguientes: no toca gastos de otro nombre', () => {
  const plan = planificarBorradoCuotas(elegido, [...candidatos, g('y1', 'Celular 2', '3/6', 2026, 12)], [cfg('c2', 'Netflix', '2/6')], 'esta_y_siguientes')
  assert.deepEqual(plan.gastoIds, ['g2', 'g3', 'g4'])
  assert.deepEqual(plan.configIds, [])
})

test('un gasto sin cuotas solo borra ese gasto, aunque se pida «y las siguientes»', () => {
  const sin = g('s1', 'Netflix', null, 2026, 11)
  const plan = planificarBorradoCuotas(sin, [sin, g('s2', 'Netflix', null, 2026, 12)], [cfg('c3', 'Netflix', null)], 'esta_y_siguientes')
  assert.deepEqual(plan, { gastoIds: ['s1'], configIds: [], posteriores: 0, configsNoTocadas: 0, hayConfigDelNombre: false, ambiguo: false })
  assert.equal(admiteBorradoDeCuotas(sin), false)
})

// Cambio respecto a la versión de hoy: antes se borraban TODAS las configs con el
// mismo nombre y total (c1 4/6 y c2 2/6). Ahora solo las de la cadena: la cuota
// actual de la config debe ser la última cuota de la cadena (aquí 4/6).
test('solo se borran las configuraciones de la cadena; las demás se cuentan como no tocadas', () => {
  const plan = planificarBorradoCuotas(
    elegido,
    candidatos,
    [cfg('c1', 'Celular', '4/6'), cfg('c2', 'Celular', '2/6'), cfg('c3', 'Celular', '1/12')],
    'esta_y_siguientes',
  )
  assert.deepEqual(plan.configIds, ['c1'])
  assert.equal(plan.configsNoTocadas, 1) // c2 2/6 (mismo total, otra cuota); c3 es de otro total
})

// Sin fusión ni adivinanzas: si dos configuraciones encajan con la cadena, borrarlas
// todas podría borrar la de otra compra, así que el plan es ambiguo (solo esta cuota).
test('dos configuraciones que encajan con la cadena: ambiguo, no se borra ninguna', () => {
  const plan = planificarBorradoCuotas(elegido, candidatos, [cfg('c1', 'Celular', '4/6'), cfg('c1b', 'Celular', '4/6')], 'esta_y_siguientes')
  assert.equal(plan.ambiguo, true)
  assert.deepEqual(plan.gastoIds, ['g2'])
  assert.deepEqual(plan.configIds, [])
})

test('los gastos de un plan anual quedan fuera', () => {
  const anual = g('a1', 'Seguro', '2/6', 2026, 11, { gasto_anual_id: 'p1' })
  const plan = planificarBorradoCuotas(anual, [anual, g('a2', 'Seguro', '3/6', 2026, 12, { gasto_anual_id: 'p1' })], [cfg('c1', 'Seguro', '3/6')], 'esta_y_siguientes')
  assert.deepEqual(plan, { gastoIds: ['a1'], configIds: [], posteriores: 0, configsNoTocadas: 0, hayConfigDelNombre: false, ambiguo: false })
  assert.equal(admiteBorradoDeCuotas(anual), false)
  // Un candidato de plan anual con el mismo nombre no se arrastra.
  const manual = g('m1', 'Seguro', '2/6', 2026, 11)
  const plan2 = planificarBorradoCuotas(manual, [manual, g('a2', 'Seguro', '3/6', 2026, 12, { gasto_anual_id: 'p1' })], [], 'esta_y_siguientes')
  assert.deepEqual(plan2.gastoIds, ['m1'])
})

test('cruza el año: diciembre → enero cuenta como posterior', () => {
  const dic = g('d1', 'TV', '3/6', 2026, 12)
  const plan = planificarBorradoCuotas(dic, [dic, g('e1', 'TV', '4/6', 2027, 1), g('v1', 'TV', '2/6', 2026, 11)], [], 'esta_y_siguientes')
  assert.deepEqual(plan.gastoIds, ['d1', 'e1'])
})

// --- I1: otra compra distinta con el mismo nombre y total ---

// Cambio de la tercera revisión: antes se ignoraba la otra compra y se borraba el resto; ahora
// la existencia de otro gasto con el mismo nombre y total fuera de la cadena es ambigua (podría
// compartir configuración) y solo se ofrece «Solo esta cuota».
test('I1: otra compra con el mismo nombre y total (otra progresión) hace el plan ambiguo', () => {
  // Compra A: 2/6 en nov, 3/6 en dic. Compra B: 5/6 en dic (mismo nombre y total).
  const a2 = g('a2', 'Celular', '2/6', 2026, 11)
  const a3 = g('a3', 'Celular', '3/6', 2026, 12)
  const b5 = g('b5', 'Celular', '5/6', 2026, 12)
  const plan = planificarBorradoCuotas(a2, [a2, a3, b5], [cfg('ca', 'Celular', '3/6'), cfg('cb', 'Celular', '5/6')], 'esta_y_siguientes')
  assert.equal(plan.ambiguo, true)
  assert.deepEqual(plan.gastoIds, ['a2'])
  assert.deepEqual(plan.configIds, [])
})

test('I1: una cuota posterior que no avanza un mes por mes no es de la misma compra: ambiguo', () => {
  const a2 = g('a2', 'Celular', '2/6', 2026, 11)
  const salto = g('s', 'Celular', '4/6', 2026, 12) // en 1 mes debería ser 3/6
  const plan = planificarBorradoCuotas(a2, [a2, salto], [cfg('ca', 'Celular', '2/6')], 'esta_y_siguientes')
  assert.equal(plan.ambiguo, true)
  assert.deepEqual(plan.gastoIds, ['a2'])
  assert.deepEqual(plan.configIds, [])
})

test('I1: sin cuotas posteriores la config se compara con la cuota del gasto elegido', () => {
  const a2 = g('a2', 'Celular', '2/6', 2026, 12)
  const plan = planificarBorradoCuotas(a2, [a2], [cfg('ca', 'Celular', '2/6'), cfg('cb', 'Celular', '4/6')], 'esta_y_siguientes')
  assert.deepEqual(plan.configIds, ['ca'])
  assert.equal(plan.configsNoTocadas, 1)
})

test('I1: sin ninguna config de la cadena no se borra ninguna y se informa', () => {
  const a2 = g('a2', 'Celular', '2/6', 2026, 12)
  const plan = planificarBorradoCuotas(a2, [a2], [], 'esta_y_siguientes')
  assert.deepEqual(plan.configIds, [])
  assert.equal(plan.configsNoTocadas, 0)
})
