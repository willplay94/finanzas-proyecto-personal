import assert from 'node:assert/strict'
import { test } from 'node:test'

import { formatearMoneda } from '../../lib/moneda.ts'
import {
  contenidoColumnaApilada,
  contenidoCurvaMes,
  contenidoRanking,
  tonoSemanticoValor,
} from './tooltip-datos.ts'

const labels = ['Ene 26', 'Feb 26', 'Mar 26']
const datasets = [
  { label: 'Mercado', data: [100, 0, 50], color: '#3B82F6' },
  { label: 'Transporte', data: [20, 0, 0], color: '#A78BFA' },
  { label: 'Otras', data: [5, 0, 0], color: '#52525B' },
]
const totales = [125, 0, 50]

test('columna apilada: mes, total mensual y desglose de todas las categorías', () => {
  const c = contenidoColumnaApilada(labels, datasets, totales, 0)
  assert.equal(c.titulo, 'Ene 26')
  assert.equal(c.total, formatearMoneda(125))
  assert.deepEqual(
    c.filas.map((f) => [f.etiqueta, f.valor]),
    [
      ['Mercado', formatearMoneda(100)],
      ['Transporte', formatearMoneda(20)],
      ['Otras', formatearMoneda(5)],
    ],
  )
  assert.equal(c.nota, undefined)
})

test('columna apilada: ceros estables y mes vacío con nota, sin omitir filas', () => {
  const c = contenidoColumnaApilada(labels, datasets, totales, 1)
  assert.equal(c.total, formatearMoneda(0))
  assert.equal(c.filas.length, 3)
  assert.ok(c.filas.every((f) => f.valor === formatearMoneda(0)))
  assert.equal(c.nota, 'Sin gastos en este mes')
})

test('columna apilada: índice fuera de rango o datasets vacíos no lanzan', () => {
  const c = contenidoColumnaApilada(labels, [], totales, 2)
  assert.equal(c.titulo, 'Mar 26')
  assert.equal(c.total, formatearMoneda(50))
  assert.deepEqual(c.filas, [])
  const sinDatos = contenidoColumnaApilada([], [], [], 0)
  assert.equal(sinDatos.titulo, '')
  assert.equal(sinDatos.total, formatearMoneda(0))
  assert.equal(sinDatos.nota, 'Sin gastos en este mes')
})

test('ranking: categoría y valor en COP sin meses', () => {
  const c = contenidoRanking({ label: 'Mercado', value: 1500000, color: '#3B82F6' })
  assert.equal(c.titulo, 'Mercado')
  assert.equal(c.total, formatearMoneda(1500000))
  assert.deepEqual(c.filas, [])
  assert.equal(c.nota, undefined)
})

test('curva: una fila por serie con nombre y valor COP, en el mes indicado', () => {
  const c = contenidoCurvaMes(
    ['Ene 26', 'Feb 26'],
    [
      { nombre: 'Ingresos', tono: 'success', valores: [1000000, 0] },
      { nombre: 'Gastos', tono: 'destructive', valores: [400000, 250000] },
    ],
    0,
  )
  assert.equal(c.titulo, 'Ene 26')
  assert.deepEqual(c.filas, [
    { etiqueta: 'Ingresos', valor: formatearMoneda(1000000), tono: 'success' },
    { etiqueta: 'Gastos', valor: formatearMoneda(400000), tono: 'destructive' },
  ])
})

test('curva: tonoPorSigno sigue el signo (negativo rojo, cero neutro) y el signo aparece en el valor', () => {
  const c = contenidoCurvaMes(
    ['Mar 26', 'Abr 26', 'May 26'],
    [{ nombre: 'Balance', tono: 'primary', valores: [-300000, 0, 120000], tonoPorSigno: true }],
    0,
  )
  assert.equal(c.filas[0]!.tono, 'destructive')
  assert.ok(c.filas[0]!.valor.includes('-'))
  assert.equal(contenidoCurvaMes(['Mar 26', 'Abr 26', 'May 26'], [{ nombre: 'Balance', tono: 'primary', valores: [-300000, 0, 120000], tonoPorSigno: true }], 1).filas[0]!.tono, 'muted')
  assert.equal(contenidoCurvaMes(['Mar 26', 'Abr 26', 'May 26'], [{ nombre: 'Balance', tono: 'primary', valores: [-300000, 0, 120000], tonoPorSigno: true }], 2).filas[0]!.tono, 'success')
})

test('curva: sin tonoPorSigno la fila conserva el tono de la serie aunque el valor sea negativo', () => {
  const c = contenidoCurvaMes(['Ene 26'], [{ nombre: 'Ingresos', tono: 'success', valores: [-50] }], 0)
  assert.equal(c.filas[0]!.tono, 'success')
})

test('curva: índice sin valores, series vacías y mes vacío no lanzan', () => {
  const sinValor = contenidoCurvaMes(['Ene 26', 'Feb 26'], [{ nombre: 'Gastos', tono: 'destructive', valores: [10] }], 1)
  assert.equal(sinValor.titulo, 'Feb 26')
  assert.equal(sinValor.filas[0]!.valor, formatearMoneda(0))
  const sinSeries = contenidoCurvaMes(['Ene 26'], [], 0)
  assert.equal(sinSeries.titulo, 'Ene 26')
  assert.deepEqual(sinSeries.filas, [])
  const fueraDeRango = contenidoCurvaMes([], [], 3)
  assert.equal(fueraDeRango.titulo, '')
  assert.deepEqual(fueraDeRango.filas, [])
})

test('tonoSemanticoValor: positivo verde, negativo rojo, cero y valores no finitos neutros', () => {
  assert.equal(tonoSemanticoValor(1), 'success')
  assert.equal(tonoSemanticoValor(-1), 'destructive')
  assert.equal(tonoSemanticoValor(0), 'muted')
  assert.equal(tonoSemanticoValor(Number.NaN), 'muted')
})
