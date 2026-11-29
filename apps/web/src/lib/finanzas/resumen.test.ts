import assert from 'node:assert/strict'
import { test } from 'node:test'

import { calcularBalanceLocal, tasaAhorro, type GastoMes, type IngresoMes } from './resumen.ts'

const gasto = (extra: Partial<GastoMes>): GastoMes => ({
  id: 'g',
  nombre: 'Gasto',
  monto: 0,
  recaudado_pagado: false,
  tipo_de_gasto: 'Otros',
  gasto_fijo_variable: 'Variable',
  gastos_con_tarjeta: null,
  cuotas: null,
  prioridad: null,
  fecha_gasto: '2026-03-05',
  ...extra,
})

const ingreso = (extra: Partial<IngresoMes>): IngresoMes => ({
  id: 'i',
  nombre: 'Ingreso',
  monto: 0,
  recaudado_pagado: false,
  tipo_de_ingreso: 'Salario',
  ingreso_fijo_variable: 'Fijo',
  fecha_ingreso: '2026-03-01',
  ...extra,
})

test('separa gastos con y sin tarjeta y calcula el balance', () => {
  const b = calcularBalanceLocal(
    [
      gasto({ nombre: 'Mercado', monto: 400000 }),
      gasto({ nombre: 'Televisor', monto: 100000, gastos_con_tarjeta: 'Nu', cuotas: '2/6' }),
    ],
    [ingreso({ monto: 1200000 })],
  )
  assert.deepEqual(b, {
    total_ingresos: 1200000,
    total_gastos_sin_tarjeta: 400000,
    total_gastos_tarjeta: 100000,
    total_gastos: 500000,
    balance: 700000,
  })
})

test('con listas vacias todo es cero y sin tasa de ahorro', () => {
  const b = calcularBalanceLocal([], [])
  assert.equal(b.balance, 0)
  assert.equal(tasaAhorro(b), null)
})

test('tasa de ahorro es balance sobre ingresos', () => {
  const b = calcularBalanceLocal([gasto({ monto: 250000 })], [ingreso({ monto: 1000000 })])
  assert.equal(tasaAhorro(b), 75)
})
