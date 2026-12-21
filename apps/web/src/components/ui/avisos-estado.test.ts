import assert from 'node:assert/strict'
import { test } from 'node:test'

import * as estado from './avisos-estado.ts'
import { agregarAviso, sinTransitorios, type AvisoItem } from './avisos-estado.ts'

const a = (id: number, mensaje: string, persistente = false): AvisoItem => ({ id, variante: 'info', mensaje, persistente })

test('limpiar conserva los avisos persistentes y quita los transitorios', () => {
  const { items, quitados } = sinTransitorios([a(1, 'uno'), a(2, 'otra compra', true), a(3, 'tres')])
  assert.deepEqual(items.map((x) => x.id), [2])
  assert.deepEqual(quitados.map((x) => x.id), [1, 3])
})

test('con demasiados avisos se descartan primero los transitorios más antiguos', () => {
  let items: AvisoItem[] = [a(1, 'importante', true), a(2, 'x'), a(3, 'y'), a(4, 'z')]
  const r = agregarAviso(items, a(5, 'w'), 4)
  items = r.items
  assert.deepEqual(items.map((x) => x.id), [1, 3, 4, 5])
  assert.deepEqual(r.quitados.map((x) => x.id), [2])
})

test('si todos son persistentes NO se descarta ninguno en silencio, aunque se supere el máximo', () => {
  const r = agregarAviso([a(1, 'p1', true), a(2, 'p2', true)], a(3, 'p3', true), 2)
  assert.deepEqual(r.items.map((x) => x.id), [1, 2, 3])
  assert.deepEqual(r.quitados, [])
})

test('un aviso transitorio nuevo se muestra aunque los persistentes ya llenen el máximo', () => {
  const previos = [a(1, 'p1', true), a(2, 'p2', true), a(3, 'p3', true), a(4, 'p4', true)]
  const r = agregarAviso(previos, a(5, 'éxito'), 4)
  assert.deepEqual(r.items.map((x) => x.id), [1, 2, 3, 4, 5])
  assert.deepEqual(r.quitados, [])
})

test('retirar quita el aviso con ese mensaje exacto (incluso persistente) y deja el resto', () => {
  const r = estado.sinAvisoConMensaje([a(1, 'fallo', true), a(2, 'otro', true), a(3, 'fallo')], 'fallo')
  assert.deepEqual(r.items.map((x) => x.id), [2])
  assert.deepEqual(r.quitados.map((x) => x.id), [1, 3])
})

test('un aviso idéntico sustituye al anterior', () => {
  const r = agregarAviso([a(1, 'igual')], a(2, 'igual', true), 4)
  assert.deepEqual(r.items.map((x) => x.id), [2])
  assert.deepEqual(r.quitados.map((x) => x.id), [1])
})
