import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  AVISO_GASTO_DE_PLAN_ANUAL,
  distribuirAutomaticamente,
  esGastoDePlanAnual,
  gastosDesdePlan,
  progresoAnual,
  resumenAnuales,
  validarGastoAnual,
} from './anuales.ts'
import type { GastoAnual, GastoVinculado } from './tipos.ts'

const anual: GastoAnual = {
  id: 'ga-1',
  nombre: 'Seguro carro',
  monto_total: 1200000,
  fecha_vencimiento: null,
  notas: null,
}

const vinculado = (extra: Partial<GastoVinculado>): GastoVinculado => ({
  id: 'v',
  gasto_anual_id: 'ga-1',
  recaudado_pagado: false,
  monto: 0,
  mes_periodo: 3,
  anio_periodo: 2026,
  ...extra,
})

test('distribución automática: piso por cuota y resto en la última', () => {
  assert.deepEqual(distribuirAutomaticamente(1000000, 3, 11, 2026), [
    { mes_periodo: 11, anio_periodo: 2026, monto: 333333 },
    { mes_periodo: 12, anio_periodo: 2026, monto: 333333 },
    { mes_periodo: 1, anio_periodo: 2027, monto: 333334 },
  ])
  assert.deepEqual(distribuirAutomaticamente(500000, 1, 6, 2026), [
    { mes_periodo: 6, anio_periodo: 2026, monto: 500000 },
  ])
})

test('progreso: pagado solo cuenta vinculados marcados, con techo 100%', () => {
  const p = progresoAnual(
    anual,
    [
      { mes_periodo: 3, anio_periodo: 2026, monto: 600000 },
      { mes_periodo: 9, anio_periodo: 2026, monto: 600000 },
    ],
    [
      vinculado({ recaudado_pagado: true, monto: 600000 }),
      vinculado({ monto: 600000, mes_periodo: 9 }),
    ],
  )
  assert.deepEqual(p, {
    pagadas: 1,
    totalCuotas: 2,
    sumaPlan: 1200000,
    pagado: 600000,
    pendiente: 600000,
    porcentaje: 50,
  })
})

test('resumen general suma totales y pagados', () => {
  const r = resumenAnuales(
    [anual, { ...anual, id: 'ga-2', monto_total: 300000 }],
    [vinculado({ recaudado_pagado: true, monto: 500000 }), vinculado({ monto: 100000 })],
  )
  assert.deepEqual(r, { cantidad: 2, totalMonto: 1500000, totalPagado: 500000, pendiente: 1000000 })
})

test('validación: obligatorios, plan vacío y suma que debe coincidir', () => {
  const plan = [{ mes_periodo: 3, anio_periodo: 2026, monto: 100000 }]
  assert.equal(validarGastoAnual('', 100000, plan), 'Completa nombre y monto total')
  assert.equal(validarGastoAnual('Seguro', 0, plan), 'Completa nombre y monto total')
  assert.equal(validarGastoAnual('Seguro', 100000, []), 'Agrega al menos una cuota al plan')
  assert.match(validarGastoAnual('Seguro', 200000, plan) ?? '', /no coincide/)
  assert.equal(validarGastoAnual('Seguro', 100000, plan), null)
})

test('al regenerar solo se crean gastos en períodos existentes', () => {
  const nuevos = gastosDesdePlan(
    [
      { mes_periodo: 3, anio_periodo: 2026, monto: 600000 },
      { mes_periodo: 9, anio_periodo: 2026, monto: 600000 },
    ],
    new Set(['2026-3']),
    'user-1',
    'ga-1',
    'Seguro carro',
  )
  assert.equal(nuevos.length, 1)
  assert.equal(nuevos[0]?.fecha_gasto, '2026-03-01')
  assert.equal(nuevos[0]?.tipo_de_gasto, 'Gasto anual')
  assert.equal(nuevos[0]?.gasto_anual_id, 'ga-1')
})

test('esGastoDePlanAnual: solo los gastos con gasto_anual_id quedan bloqueados para borrar', () => {
  assert.equal(esGastoDePlanAnual({ gasto_anual_id: 'ga-1' }), true)
  assert.equal(esGastoDePlanAnual({ gasto_anual_id: null }), false)
  assert.equal(esGastoDePlanAnual({ gasto_anual_id: '' }), false)
  assert.equal(esGastoDePlanAnual({}), false)
  assert.equal(AVISO_GASTO_DE_PLAN_ANUAL, 'Este gasto proviene de un plan anual. Elimínalo desde Gastos anuales.')
})
