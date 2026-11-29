import assert from 'node:assert/strict'
import { test } from 'node:test'

import { formatearMoneda, formatearMonedaCorta } from './moneda.ts'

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
