import assert from 'node:assert/strict'
import { test } from 'node:test'

import { formatearMoneda, formatearMonedaCorta, formatearPorcentaje } from './moneda.ts'

// Caracterizacion del formato COP del legacy (js/utils.js):
// es-CO, peso colombiano, sin decimales. Intl separa el signo con
// espacio duro (U+00A0), igual en el legacy y aqui.
const NBSP = '\u00A0'

test('formatea COP sin decimales con separador de miles', () => {
  assert.equal(formatearMoneda(516761), `$${NBSP}516.761`)
  assert.equal(formatearMoneda(0), `$${NBSP}0`)
  assert.equal(formatearMoneda(4516761), `$${NBSP}4.516.761`)
})

test('version corta compacta k, M y B', () => {
  assert.equal(formatearMonedaCorta(999), `$${NBSP}999`)
  assert.equal(formatearMonedaCorta(1500), '$2k')
  assert.equal(formatearMonedaCorta(2000000), '$2M')
  assert.equal(formatearMonedaCorta(2500000), '$2,5M')
  assert.equal(formatearMonedaCorta(1500000000), '$1,5B')
  assert.equal(formatearMonedaCorta(-2500000), '-$2,5M')
})

test('porcentaje en es-CO con coma decimal y decimales configurables', () => {
  assert.equal(formatearPorcentaje(12.34), '12,3%')
  assert.equal(formatearPorcentaje(12.5, 0), '13%')
  assert.equal(formatearPorcentaje(0), '0,0%')
  assert.equal(formatearPorcentaje(-4.25, 2), '-4,25%')
})
