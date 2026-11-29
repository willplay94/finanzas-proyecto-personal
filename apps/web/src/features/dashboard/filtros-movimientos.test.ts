import assert from 'node:assert/strict'
import { test } from 'node:test'

import { totalMontos } from '../../lib/finanzas/fijos.ts'
import type { GastoMes, IngresoMes } from '../../lib/finanzas/resumen.ts'
import {
  FILTROS_GASTOS_INICIALES,
  FILTROS_INGRESOS_INICIALES,
  filtrarGastos,
  filtrarIngresos,
  hayFiltrosGastoActivos,
  hayFiltrosIngresoActivos,
  normalizarTexto,
  opcionesGastos,
  opcionesIngresos,
  SIN_TARJETA,
  type FiltrosGastos,
  type FiltrosIngresos,
} from './filtros-movimientos.ts'

// Fixtures sintéticos: no son datos reales de usuarios.
function gasto(sobre: Partial<GastoMes> & { nombre: string; monto: number }): GastoMes {
  return {
    id: sobre.id ?? `g-${sobre.nombre}`,
    recaudado_pagado: false,
    tipo_de_gasto: 'Servicios',
    gasto_fijo_variable: 'Fijo',
    gastos_con_tarjeta: null,
    cuotas: null,
    prioridad: null,
    fecha_gasto: '2026-11-05',
    ...sobre,
  }
}

function ingreso(sobre: Partial<IngresoMes> & { nombre: string; monto: number }): IngresoMes {
  return {
    id: sobre.id ?? `i-${sobre.nombre}`,
    recaudado_pagado: false,
    tipo_de_ingreso: 'Salario',
    ingreso_fijo_variable: 'Fijo',
    fecha_ingreso: '2026-11-01',
    ...sobre,
  }
}

const GASTOS: GastoMes[] = [
  gasto({ nombre: 'Électricité', monto: 120000, tipo_de_gasto: 'Servicios', recaudado_pagado: true, prioridad: 'Alta' }),
  gasto({ nombre: 'Netflix', monto: 45000, tipo_de_gasto: 'Suscripciones', gastos_con_tarjeta: 'Visa Oro', cuotas: '1/6', prioridad: 'Baja' }),
  gasto({ nombre: 'Mercado', monto: 380000, gasto_fijo_variable: 'Variable', tipo_de_gasto: 'Alimentación', gastos_con_tarjeta: 'Mastercard', prioridad: 'Alta' }),
  gasto({ nombre: 'Celular', monto: 90000, tipo_de_gasto: 'Servicios', gastos_con_tarjeta: '', cuotas: 'abc', prioridad: null }),
  gasto({ nombre: 'Gimnasio', monto: 70000, tipo_de_gasto: '', gastos_con_tarjeta: '   ', cuotas: '' }),
]

const INGRESOS: IngresoMes[] = [
  ingreso({ nombre: 'Nómina', monto: 3000000, recaudado_pagado: true }),
  ingreso({ nombre: 'Freelance Diseño', monto: 500000, tipo_de_ingreso: 'Trabajo independiente', ingreso_fijo_variable: 'Variable' }),
  ingreso({ nombre: 'Venta usados', monto: 80000, tipo_de_ingreso: 'Ventas', ingreso_fijo_variable: 'Variable', recaudado_pagado: true }),
]

const F_GASTOS: FiltrosGastos = { ...FILTROS_GASTOS_INICIALES }
const F_INGRESOS: FiltrosIngresos = { ...FILTROS_INGRESOS_INICIALES }

test('normalizarTexto quita tildes, pasa a minúsculas y recorta espacios', () => {
  assert.equal(normalizarTexto('  Électricité  '), 'electricite')
  assert.equal(normalizarTexto('CAFÉ'), 'cafe')
  assert.equal(normalizarTexto('Año Nuevo'), 'ano nuevo')
  assert.equal(normalizarTexto(null), '')
  assert.equal(normalizarTexto(undefined), '')
  assert.equal(normalizarTexto(''), '')
})

test('búsqueda por nombre sin distinguir tildes ni mayúsculas', () => {
  assert.deepEqual(
    filtrarGastos(GASTOS, { ...F_GASTOS, texto: 'ÉLECTRICITÉ' }).map((g) => g.nombre),
    ['Électricité'],
  )
  assert.deepEqual(
    filtrarGastos(GASTOS, { ...F_GASTOS, texto: 'electricite' }).map((g) => g.nombre),
    ['Électricité'],
  )
})

test('búsqueda por categoría sin coincidir con el nombre', () => {
  const r = filtrarGastos(GASTOS, { ...F_GASTOS, texto: 'suscrip' })
  assert.deepEqual(r.map((g) => g.nombre), ['Netflix'])
})

test('búsqueda de texto con espacios sobrantes usa el valor recortado', () => {
  const r = filtrarGastos(GASTOS, { ...F_GASTOS, texto: '   mercado  ' })
  assert.deepEqual(r.map((g) => g.nombre), ['Mercado'])
})

test('búsqueda de ingresos por nombre y por categoría', () => {
  assert.deepEqual(
    filtrarIngresos(INGRESOS, { ...F_INGRESOS, texto: 'diseno' }).map((i) => i.nombre),
    ['Freelance Diseño'],
  )
  assert.deepEqual(
    filtrarIngresos(INGRESOS, { ...F_INGRESOS, texto: 'INDEPENDIENTE' }).map((i) => i.nombre),
    ['Freelance Diseño'],
  )
})

test('los filtros se combinan con AND', () => {
  const r = filtrarGastos(GASTOS, { ...F_GASTOS, categoria: 'Servicios', estado: 'no_pagado' })
  assert.deepEqual(r.map((g) => g.nombre), ['Celular'])
  const vacio = filtrarGastos(GASTOS, { ...F_GASTOS, texto: 'netflix', prioridad: 'Alta' })
  assert.deepEqual(vacio, [])
})

test('estado de gasto: pagado usa recaudado_pagado === true y no_pagado el resto', () => {
  assert.deepEqual(
    filtrarGastos(GASTOS, { ...F_GASTOS, estado: 'pagado' }).map((g) => g.nombre),
    ['Électricité'],
  )
  const noPagados = filtrarGastos(GASTOS, { ...F_GASTOS, estado: 'no_pagado' }).map((g) => g.nombre)
  assert.equal(noPagados.length, GASTOS.length - 1)
  assert.ok(!noPagados.includes('Électricité'))
})

test('estado de gasto con recaudado_pagado no booleano cuenta como no pagado', () => {
  const malformado = [gasto({ nombre: 'Raro', monto: 1, recaudado_pagado: 'si' as unknown as boolean })]
  assert.equal(filtrarGastos(malformado, { ...F_GASTOS, estado: 'pagado' }).length, 0)
  assert.equal(filtrarGastos(malformado, { ...F_GASTOS, estado: 'no_pagado' }).length, 1)
})

test('estado de ingreso: recibido y no_recibido', () => {
  assert.deepEqual(
    filtrarIngresos(INGRESOS, { ...F_INGRESOS, estado: 'recibido' }).map((i) => i.nombre),
    ['Nómina', 'Venta usados'],
  )
  assert.deepEqual(
    filtrarIngresos(INGRESOS, { ...F_INGRESOS, estado: 'no_recibido' }).map((i) => i.nombre),
    ['Freelance Diseño'],
  )
})

test('prioridad: valor presente filtra y null solo coincide con todas', () => {
  assert.deepEqual(
    filtrarGastos(GASTOS, { ...F_GASTOS, prioridad: 'Alta' }).map((g) => g.nombre),
    ['Électricité', 'Mercado'],
  )
  assert.equal(filtrarGastos(GASTOS, F_GASTOS).length, GASTOS.length)
  assert.ok(!filtrarGastos(GASTOS, { ...F_GASTOS, prioridad: 'Baja' }).some((g) => g.prioridad === null))
})

test('cuotas: "1/6" tiene cuotas; null, "", "abc" y "0/3" no', () => {
  assert.deepEqual(
    filtrarGastos(GASTOS, { ...F_GASTOS, cuotas: 'con' }).map((g) => g.nombre),
    ['Netflix'],
  )
  const sin = filtrarGastos(GASTOS, { ...F_GASTOS, cuotas: 'sin' }).map((g) => g.nombre)
  assert.deepEqual(sin, ['Électricité', 'Mercado', 'Celular', 'Gimnasio'])
  const cero = [gasto({ nombre: 'Cero', monto: 1, cuotas: '0/3' })]
  assert.equal(filtrarGastos(cero, { ...F_GASTOS, cuotas: 'sin' }).length, 1)
})

test('tarjeta: por nombre y sin tarjeta para null, undefined y vacío', () => {
  assert.deepEqual(
    filtrarGastos(GASTOS, { ...F_GASTOS, tarjeta: 'Visa Oro' }).map((g) => g.nombre),
    ['Netflix'],
  )
  const sinTarjeta = filtrarGastos(GASTOS, { ...F_GASTOS, tarjeta: SIN_TARJETA }).map((g) => g.nombre)
  assert.deepEqual(sinTarjeta, ['Électricité', 'Celular', 'Gimnasio'])
  const conUndefined = [gasto({ nombre: 'Sin campo', monto: 1, gastos_con_tarjeta: undefined as unknown as null })]
  assert.equal(filtrarGastos(conUndefined, { ...F_GASTOS, tarjeta: SIN_TARJETA }).length, 1)
})

test('el sentinel de sin tarjeta no colisiona con un nombre de tarjeta literal', () => {
  const literal = [gasto({ nombre: 'Literal', monto: 1, gastos_con_tarjeta: '__sin_tarjeta__' })]
  assert.equal(filtrarGastos(literal, { ...F_GASTOS, tarjeta: SIN_TARJETA }).length, 0)
  assert.equal(filtrarGastos(literal, { ...F_GASTOS, tarjeta: '__sin_tarjeta__' }).length, 1)
})

test('opciones dinámicas: sin duplicados, ordenadas y sin vacíos', () => {
  const datos = [
    gasto({ nombre: 'a', monto: 1, tipo_de_gasto: 'Servicios', prioridad: 'Media', gastos_con_tarjeta: 'Visa' }),
    gasto({ nombre: 'b', monto: 1, tipo_de_gasto: 'Alimentación', prioridad: 'Alta', gastos_con_tarjeta: 'Visa' }),
    gasto({ nombre: 'c', monto: 1, tipo_de_gasto: 'Servicios', prioridad: null, gastos_con_tarjeta: '  ' }),
    gasto({ nombre: 'd', monto: 1, tipo_de_gasto: '', prioridad: 'Alta', gastos_con_tarjeta: 'Amex' }),
  ]
  const opts = opcionesGastos(datos)
  assert.deepEqual(opts.categorias, ['Alimentación', 'Servicios'])
  assert.deepEqual(opts.prioridades, ['Alta', 'Media'])
  assert.deepEqual(opts.tarjetas, ['Amex', 'Visa'])
  assert.deepEqual(opcionesIngresos(INGRESOS).categorias, ['Salario', 'Trabajo independiente', 'Ventas'])
})

test('sin filtros devuelve todas las filas como copia nueva y sin mutar', () => {
  const copia = structuredClone(GASTOS)
  const r = filtrarGastos(GASTOS, F_GASTOS)
  assert.equal(r.length, GASTOS.length)
  assert.notEqual(r, GASTOS)
  assert.deepEqual(GASTOS, copia)
  assert.equal(hayFiltrosGastoActivos(F_GASTOS), false)
  assert.equal(hayFiltrosIngresoActivos(F_INGRESOS), false)
})

test('arrays vacíos no producen errores ni NaN', () => {
  assert.deepEqual(filtrarGastos([], { ...F_GASTOS, texto: 'x', tarjeta: SIN_TARJETA }), [])
  assert.deepEqual(filtrarIngresos([], { ...F_INGRESOS, estado: 'recibido' }), [])
  assert.equal(totalMontos(filtrarGastos([], F_GASTOS)), 0)
  assert.deepEqual(opcionesGastos([]), { categorias: [], prioridades: [], tarjetas: [] })
})

test('un texto solo con espacios no cuenta como filtro activo', () => {
  assert.equal(hayFiltrosGastoActivos({ ...F_GASTOS, texto: '   ' }), false)
  assert.equal(hayFiltrosIngresoActivos({ ...F_INGRESOS, texto: '  ' }), false)
  assert.equal(hayFiltrosGastoActivos({ ...F_GASTOS, tarjeta: 'Visa Oro' }), true)
})

test('invariante: total visible más excluidos iguala el total general', () => {
  const filtros: FiltrosGastos = { ...F_GASTOS, categoria: 'Servicios' }
  const visibles = filtrarGastos(GASTOS, filtros)
  const excluidos = GASTOS.filter((g) => !visibles.includes(g))
  assert.equal(totalMontos(visibles) + totalMontos(excluidos), totalMontos(GASTOS))
  assert.equal(totalMontos(visibles), 120000 + 90000)
  assert.equal(totalMontos(GASTOS), 120000 + 45000 + 380000 + 90000 + 70000)
})

test('filtrar no altera las filas originales ni sus importes', () => {
  const copia = structuredClone(INGRESOS)
  const antes = totalMontos(INGRESOS)
  filtrarIngresos(INGRESOS, { ...F_INGRESOS, estado: 'recibido', texto: 'nomina' })
  assert.deepEqual(INGRESOS, copia)
  assert.equal(totalMontos(INGRESOS), antes)
})
