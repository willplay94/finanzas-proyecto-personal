import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BdMemoria, USER, type Fila } from './bd-memoria.pruebas.ts'
import { cargarGastosConCuotas } from './deuda-servicio.ts'

const gasto = (id: string, cuotas: string | null, user = USER): Fila => ({
  id,
  user_id: user,
  nombre: 'X',
  monto: 1,
  cuotas,
  recaudado_pagado: false,
  anio_periodo: 2026,
  mes_periodo: 1,
})

test('concatena varias paginas, filtra por usuario y cuotas no nulas', async () => {
  const bd = new BdMemoria()
  bd.tablas.gastos = [
    gasto('a1', '1/3'), gasto('a2', '2/3'), gasto('a3', '3/3'), gasto('a4', '1/2'), gasto('a5', '2/2'),
    gasto('a6', null), gasto('b1', '1/3', 'otro'),
  ]
  const r = await cargarGastosConCuotas(bd.cliente(), USER, 2)
  assert.deepEqual(r.map((g) => g.id), ['a1', 'a2', 'a3', 'a4', 'a5'])
  assert.equal(bd.llamadas.get('gastos.select'), 4)
})

test('si una pagina completa coincide con el total pide otra vacia', async () => {
  const bd = new BdMemoria()
  bd.tablas.gastos = [gasto('a1', '1/3'), gasto('a2', '2/3')]
  const r = await cargarGastosConCuotas(bd.cliente(), USER, 2)
  assert.equal(r.length, 2)
  assert.equal(bd.llamadas.get('gastos.select'), 2)
})

test('error en la segunda pagina lanza y no devuelve parciales', async () => {
  const bd = new BdMemoria()
  bd.tablas.gastos = [gasto('a1', '1/3'), gasto('a2', '2/3'), gasto('a3', '3/3')]
  bd.fallaEnLlamada.set('gastos.select', 2)
  await assert.rejects(() => cargarGastosConCuotas(bd.cliente(), USER, 2), /Error cargando gastos con cuotas/)
})

test('una pagina corta no detiene la carga: el servidor limita las filas por respuesta', async () => {
  const bd = new BdMemoria()
  bd.tablas.gastos = [
    gasto('a1', '1/5'), gasto('a2', '2/5'), gasto('a3', '3/5'), gasto('a4', '4/5'), gasto('a5', '5/5'),
  ]
  bd.maxFilas = 2
  const r = await cargarGastosConCuotas(bd.cliente(), USER, 4)
  assert.deepEqual(r.map((g) => g.id), ['a1', 'a2', 'a3', 'a4', 'a5'])
})

test('devuelve las filas ordenadas por id aunque esten desordenadas en la tabla', async () => {
  const bd = new BdMemoria()
  bd.tablas.gastos = [gasto('a3', '3/3'), gasto('a1', '1/3'), gasto('a2', '2/3')]
  const r = await cargarGastosConCuotas(bd.cliente(), USER, 2)
  assert.deepEqual(r.map((g) => g.id), ['a1', 'a2', 'a3'])
})
