import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  categoriasUnicasOrdenadas,
  ordenarPorMontoDesc,
  planesAnualesPendientes,
  planificarDuplicacionGastosFijos,
  planificarDuplicacionIngresosFijos,
  planificarMaterializacionAnuales,
  totalMontos,
  validarGastoFijo,
  validarIngresoFijo,
} from './fijos.ts'
import type { GastoFijoConfig, IngresoFijoConfig } from './tipos.ts'

// Caracterizacion de duplicarFijosAlNuevoMes() y
// materializarPlanesPendientes() del legacy (js/periodos.js).

const CTX = { userId: 'user-1', anio: 2026, mes: 3 }

const configGasto = (extra: Partial<GastoFijoConfig>): GastoFijoConfig => ({
  id: 'cfg-1',
  nombre: 'Arriendo',
  monto: 1200000,
  tipo_de_gasto: 'Vivienda',
  gastos_con_tarjeta: null,
  cuotas: null,
  prioridad: 'Alta',
  ...extra,
})

test('duplica un fijo al dia 1 del nuevo mes, sin pagar', () => {
  const plan = planificarDuplicacionGastosFijos([configGasto({})], new Set(), CTX)
  assert.equal(plan.aInsertar.length, 1)
  assert.deepEqual(plan.aInsertar[0], {
    user_id: 'user-1',
    nombre: 'Arriendo',
    monto: 1200000,
    tipo_de_gasto: 'Vivienda',
    gasto_fijo_variable: 'Fijo',
    gastos_con_tarjeta: null,
    cuotas: null,
    prioridad: 'Alta',
    recaudado_pagado: false,
    fecha_gasto: '2026-03-01',
    mes_periodo: 3,
    anio_periodo: 2026,
  })
  assert.deepEqual(plan.aActualizarCuota, [])
  assert.deepEqual(plan.aEliminarIds, [])
})

test('es idempotente por nombre: lo que ya esta en el mes se omite', () => {
  const plan = planificarDuplicacionGastosFijos(
    [configGasto({ cuotas: '6/6' })],
    new Set(['Arriendo']),
    CTX,
  )
  assert.deepEqual(plan.aInsertar, [])
  // Aunque la cuota este completa, la omision ocurre antes: no se elimina.
  assert.deepEqual(plan.aEliminarIds, [])
  assert.deepEqual(plan.omitidos, ['Arriendo'])
})

test('avanza la cuota al duplicar y agenda actualizar la config', () => {
  const plan = planificarDuplicacionGastosFijos(
    [configGasto({ id: 'cfg-9', nombre: 'Televisor', cuotas: '2/6' })],
    new Set(),
    CTX,
  )
  assert.equal(plan.aInsertar[0]?.cuotas, '3/6')
  assert.deepEqual(plan.aActualizarCuota, [{ id: 'cfg-9', cuotas: '3/6' }])
})

test('cuota completada: no se duplica y se elimina de la config', () => {
  const plan = planificarDuplicacionGastosFijos(
    [configGasto({ id: 'cfg-7', nombre: 'Nevera', cuotas: '6/6' })],
    new Set(),
    CTX,
  )
  assert.deepEqual(plan.aInsertar, [])
  assert.deepEqual(plan.aEliminarIds, ['cfg-7'])
})

test('duplica ingresos fijos omitiendo los ya presentes por nombre', () => {
  const configs: IngresoFijoConfig[] = [
    { id: 'ci-1', nombre: 'Salario', monto: 5000000, tipo_de_ingreso: 'Salario' },
    { id: 'ci-2', nombre: 'Arriendo local', monto: 800000, tipo_de_ingreso: 'Otros' },
  ]
  const nuevos = planificarDuplicacionIngresosFijos(configs, new Set(['Salario']), CTX)
  assert.equal(nuevos.length, 1)
  assert.equal(nuevos[0]?.nombre, 'Arriendo local')
  assert.equal(nuevos[0]?.fecha_ingreso, '2026-03-01')
  assert.equal(nuevos[0]?.ingreso_fijo_variable, 'Fijo')
})

test('materializa los anuales planificados no materializados', () => {
  const nuevos = planificarMaterializacionAnuales(
    [
      { gasto_anual_id: 'ga-1', nombre: 'Seguro carro', monto: 2400000 },
      { gasto_anual_id: 'ga-2', nombre: 'Impuesto predial', monto: 900000 },
    ],
    new Set(['ga-2']),
    CTX,
  )
  assert.equal(nuevos.length, 1)
  assert.deepEqual(nuevos[0], {
    user_id: 'user-1',
    nombre: 'Seguro carro',
    monto: 2400000,
    tipo_de_gasto: 'Gasto anual',
    gasto_fijo_variable: 'Fijo',
    prioridad: 'Media',
    recaudado_pagado: false,
    fecha_gasto: '2026-03-01',
    mes_periodo: 3,
    anio_periodo: 2026,
    gasto_anual_id: 'ga-1',
  })
})

test('pantalla de fijos: categorias unicas ordenadas sin vacias', () => {
  assert.deepEqual(categoriasUnicasOrdenadas(['Mercado', null, 'Salud', 'Mercado', '']), [
    'Mercado',
    'Salud',
  ])
})

test('pantalla de fijos: orden por monto descendente y total', () => {
  const filas = [{ monto: 100 }, { monto: 900 }, { monto: 300 }]
  assert.deepEqual(
    ordenarPorMontoDesc(filas).map((f) => f.monto),
    [900, 300, 100],
  )
  assert.equal(totalMontos(filas), 1300)
})

test('validaciones de gasto fijo como el legacy', () => {
  const base = {
    nombre: 'Netflix',
    monto: 44900,
    tipo_de_gasto: 'Suscripciones',
    gastos_con_tarjeta: null,
    cuotas: null,
    prioridad: 'Media',
  }
  assert.equal(validarGastoFijo(base), null)
  assert.equal(validarGastoFijo({ ...base, nombre: '  ' }), 'Completa los campos obligatorios')
  assert.equal(validarGastoFijo({ ...base, monto: 0 }), 'Completa los campos obligatorios')
  assert.match(validarGastoFijo({ ...base, cuotas: 'seis' }) ?? '', /Formato de cuotas inválido/)
  assert.equal(validarGastoFijo({ ...base, cuotas: '2/6' }), null)
})

test('validaciones de ingreso fijo como el legacy', () => {
  assert.equal(
    validarIngresoFijo({ nombre: 'Salario', monto: 100, tipo_de_ingreso: 'Salario' }),
    null,
  )
  assert.equal(
    validarIngresoFijo({ nombre: '', monto: 100, tipo_de_ingreso: 'Salario' }),
    'Completa los campos obligatorios',
  )
})

test('planes pendientes: excluye solo el periodo ya materializado', () => {
  const planes = [
    { id: 'p1', gasto_anual_id: 'ga-1', nombre: 'Seguro', monto: 100, mes_periodo: 3, anio_periodo: 2026 },
    { id: 'p2', gasto_anual_id: 'ga-1', nombre: 'Seguro', monto: 100, mes_periodo: 9, anio_periodo: 2026 },
  ]
  const pendientes = planesAnualesPendientes(planes, [
    { gasto_anual_id: 'ga-1', anio_periodo: 2026, mes_periodo: 3 },
  ])
  assert.deepEqual(pendientes.map((p) => p.id), ['p2'])
})
