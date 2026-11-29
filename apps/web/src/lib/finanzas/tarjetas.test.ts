import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { GastoMes } from './resumen.ts'
import {
  FILTROS_TARJETA_VACIOS,
  agruparFijosVariables,
  filtrarGastosTarjeta,
  totalesPorTarjeta,
  validarTarjeta,
} from './tarjetas.ts'
import type { Tarjeta } from './tipos.ts'

const gasto = (extra: Partial<GastoMes>): GastoMes => ({
  id: 'g',
  nombre: 'Compra',
  monto: 0,
  recaudado_pagado: false,
  tipo_de_gasto: 'Gustos',
  gasto_fijo_variable: 'Variable',
  gastos_con_tarjeta: null,
  cuotas: null,
  prioridad: null,
  fecha_gasto: '2026-03-05',
  ...extra,
})

const tarjetas: Tarjeta[] = [
  { id: 't1', nombre: 'Nu', dia_corte: 15 },
  { id: 't2', nombre: 'Davivienda', dia_corte: 20 },
]

test('totales del mes por nombre de tarjeta, ignorando gastos sin tarjeta', () => {
  const mapa = totalesPorTarjeta([
    gasto({ monto: 100000, gastos_con_tarjeta: 'Nu' }),
    gasto({ monto: 50000, gastos_con_tarjeta: 'Nu' }),
    gasto({ monto: 80000, gastos_con_tarjeta: 'Davivienda' }),
    gasto({ monto: 999999 }),
  ])
  assert.deepEqual(mapa.get('Nu'), { total: 150000, cantidad: 2 })
  assert.deepEqual(mapa.get('Davivienda'), { total: 80000, cantidad: 1 })
  assert.equal(mapa.size, 2)
})

test('validacion: obligatorios y duplicado sin distinguir mayusculas', () => {
  assert.equal(validarTarjeta('', 15, tarjetas, null), 'Completa los campos obligatorios')
  assert.equal(validarTarjeta('Visa', 0, tarjetas, null), 'Completa los campos obligatorios')
  assert.equal(validarTarjeta(' nu ', 15, tarjetas, null), 'Ya existe una tarjeta con ese nombre')
  // Editar la misma tarjeta con su nombre no es duplicado.
  assert.equal(validarTarjeta('Nu', 15, tarjetas, 't1'), null)
  assert.equal(validarTarjeta('Visa', 31, tarjetas, null), null)
})

test('filtros combinados igual que aplicarFiltrosTarjetas', () => {
  const gastos = [
    gasto({ id: '1', nombre: 'Cine', monto: 10, gastos_con_tarjeta: 'Nu', tipo_de_gasto: 'Gustos' }),
    gasto({
      id: '2',
      nombre: 'Arriendo',
      monto: 20,
      gastos_con_tarjeta: 'Nu',
      gasto_fijo_variable: 'Fijo',
      recaudado_pagado: true,
      tipo_de_gasto: 'Vivienda',
    }),
    gasto({ id: '3', nombre: 'Efectivo', monto: 30 }),
  ]
  assert.deepEqual(
    filtrarGastosTarjeta(gastos, FILTROS_TARJETA_VACIOS).map((g) => g.id),
    ['1', '2'],
  )
  assert.deepEqual(
    filtrarGastosTarjeta(gastos, { ...FILTROS_TARJETA_VACIOS, tipo: 'Fijo' }).map((g) => g.id),
    ['2'],
  )
  assert.deepEqual(
    filtrarGastosTarjeta(gastos, { ...FILTROS_TARJETA_VACIOS, pagado: 'no_pagado' }).map(
      (g) => g.id,
    ),
    ['1'],
  )
  assert.deepEqual(
    filtrarGastosTarjeta(gastos, { ...FILTROS_TARJETA_VACIOS, texto: '  CIN ' }).map((g) => g.id),
    ['1'],
  )
  const grupos = agruparFijosVariables(filtrarGastosTarjeta(gastos, FILTROS_TARJETA_VACIOS))
  assert.deepEqual(grupos.fijos.map((g) => g.id), ['2'])
  assert.deepEqual(grupos.variables.map((g) => g.id), ['1'])
})
