import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  esDeudaActiva,
  esDeudaCompletada,
  esSuscripcion,
  progresoDeuda,
  resumenDeuda,
  separarControlDeuda,
} from './deuda.ts'
import type { GastoFijoConfig } from './tipos.ts'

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

test('suscripcion se reconoce por categorias protegidas sin distinguir caso', () => {
  assert.equal(esSuscripcion('Suscripciones'), true)
  assert.equal(esSuscripcion('  SUSCRIPCIÓN '), true)
  assert.equal(esSuscripcion('suscripcion'), true)
  assert.equal(esSuscripcion('Subscripciones'), true)
  assert.equal(esSuscripcion('Servicios'), false)
  assert.equal(esSuscripcion(null), false)
})

test('separa deudas con cuotas y suscripciones desde los fijos', () => {
  const { deudas, suscripciones } = separarControlDeuda([
    registro({ id: '1', nombre: 'Televisor', cuotas: '2/6' }),
    registro({ id: '2', nombre: 'Netflix', tipo_de_gasto: 'Suscripciones' }),
    registro({ id: '3', nombre: 'Arriendo' }),
  ])
  assert.deepEqual(deudas.map((d) => d.id), ['1'])
  assert.deepEqual(suscripciones.map((s) => s.id), ['2'])
})

test('progreso de deuda: pagadas limitadas al total y montos derivados', () => {
  const p = progresoDeuda(registro({ monto: 100000, cuotas: '2/6' }))
  assert.deepEqual(p, {
    pagadas: 2,
    total: 6,
    cuotaTexto: '2/6',
    montoCuota: 100000,
    totalDeuda: 600000,
    pagado: 200000,
    pendiente: 400000,
    porcentaje: (2 / 6) * 100,
  })
  const sobregirada = progresoDeuda(registro({ monto: 100000, cuotas: '8/6' }))
  assert.equal(sobregirada?.pagadas, 6)
  assert.equal(sobregirada?.pendiente, 0)
  assert.equal(sobregirada?.porcentaje, 100)
  assert.equal(progresoDeuda(registro({})), null)
})

test('predicados de deuda activa y completada según cuotas', () => {
  assert.equal(esDeudaActiva('2/6'), true)
  assert.equal(esDeudaCompletada('2/6'), false)
  assert.equal(esDeudaActiva('6/6'), false)
  assert.equal(esDeudaCompletada('6/6'), true)
  assert.equal(esDeudaActiva('8/6'), false)
  assert.equal(esDeudaCompletada('8/6'), true)
  for (const invalido of [null, undefined, '', '0/6', 'abc']) {
    assert.equal(esDeudaActiva(invalido), false)
    assert.equal(esDeudaCompletada(invalido), false)
  }
})

test('separarControlDeuda deja fuera de deudas los ciclos completados N/N', () => {
  const { deudas } = separarControlDeuda([
    registro({ id: '1', cuotas: '2/6' }),
    registro({ id: '2', cuotas: '6/6' }),
    registro({ id: '3', cuotas: '8/6' }),
    registro({ id: '4', cuotas: 'abc' }),
    registro({ id: '5', cuotas: null }),
  ])
  assert.deepEqual(deudas.map((d) => d.id), ['1'])
})

test('suscripcion protegida con cuotas completadas sigue en suscripciones', () => {
  const { deudas, suscripciones } = separarControlDeuda([
    registro({ id: '1', monto: 44900, tipo_de_gasto: 'Suscripciones', cuotas: '6/6' }),
  ])
  assert.deepEqual(deudas, [])
  assert.deepEqual(suscripciones.map((s) => s.id), ['1'])
  const resumen = resumenDeuda(deudas, suscripciones)
  assert.equal(resumen.cantidadSuscripciones, 1)
  assert.equal(resumen.mensualSuscripciones, 44900)
  assert.equal(resumen.anualSuscripciones, 538800)
})

test('resumen ignora deudas completadas aunque lleguen mezcladas', () => {
  const mezcla = [
    registro({ id: '1', monto: 100000, cuotas: '2/6' }),
    registro({ id: '2', monto: 50000, cuotas: '5/5' }),
  ]
  const resumen = resumenDeuda(mezcla, [])
  assert.equal(resumen.cantidadDeudas, 1)
  assert.equal(resumen.pendienteDeudas, 400000)
})

test('resumen: pendiente de deudas y costo mensual/anual de suscripciones', () => {
  const deudas = [
    registro({ id: '1', monto: 100000, cuotas: '2/6' }),
    registro({ id: '2', monto: 50000, cuotas: '5/5' }),
  ]
  const suscripciones = [
    registro({ id: '3', monto: 44900, tipo_de_gasto: 'Suscripciones' }),
    registro({ id: '4', monto: 21900, tipo_de_gasto: 'Suscripciones' }),
  ]
  assert.deepEqual(resumenDeuda(deudas, suscripciones), {
    // Cambio aprobado: el 5/5 completado ya no cuenta como deuda activa.
    cantidadDeudas: 1,
    pendienteDeudas: 400000,
    cantidadSuscripciones: 2,
    mensualSuscripciones: 66800,
    anualSuscripciones: 801600,
  })
})
