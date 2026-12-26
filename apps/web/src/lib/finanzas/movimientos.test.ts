import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  diaCorteParaTarjeta,
  esAdministrador,
  esElPropioAdmin,
  periodoParaGasto,
  prepararGastoParaGuardar,
  validarNuevoUsuario,
  type GastoDatos,
} from './movimientos.ts'
import type { Tarjeta } from './tipos.ts'

const base: GastoDatos = {
  nombre: 'Televisor',
  monto: 600000,
  tipo_de_gasto: 'Gustos',
  gasto_fijo_variable: 'Variable',
  gastos_con_tarjeta: 'Nu',
  cuotas: '',
  prioridad: 'Media',
  fecha_gasto: '2026-02-20',
}

const tarjetas: Tarjeta[] = [{ id: 't1', nombre: 'Nu', dia_corte: 20 }]

test('con cuotas al crear: pasa a Fijo y el monto se divide entre cuotas', () => {
  const r = prepararGastoParaGuardar({ ...base, cuotas: '1/6' }, true)
  assert.ok(!('error' in r))
  if ('error' in r) return
  assert.equal(r.datos.gasto_fijo_variable, 'Fijo')
  assert.equal(r.datos.monto, 100000)
  assert.equal(r.avisos.length, 2)
})

test('al editar con cuotas no se re-divide el monto', () => {
  const r = prepararGastoParaGuardar({ ...base, monto: 100000, cuotas: '2/6' }, false)
  assert.ok(!('error' in r))
  if ('error' in r) return
  assert.equal(r.datos.monto, 100000)
  assert.equal(r.datos.gasto_fijo_variable, 'Fijo')
})

test('obligatorios y formato de cuotas', () => {
  assert.deepEqual(prepararGastoParaGuardar({ ...base, nombre: ' ' }, true), {
    error: 'Completa los campos obligatorios',
  })
  assert.match(
    'error' in prepararGastoParaGuardar({ ...base, cuotas: 'seis' }, true)
      ? (prepararGastoParaGuardar({ ...base, cuotas: 'seis' }, true) as { error: string }).error
      : '',
    /Formato de cuotas inválido/,
  )
})

test('periodo del gasto usa el corte de su tarjeta, con 15 por defecto', () => {
  // Nu corta el 20: el 20-feb queda en febrero.
  assert.deepEqual(periodoParaGasto(base, tarjetas), { mes_periodo: 2, anio_periodo: 2026 })
  // Sin tarjeta en cache se usa el corte por defecto (15) si hay nombre.
  assert.equal(diaCorteParaTarjeta(tarjetas, 'Otra'), 15)
  assert.deepEqual(periodoParaGasto({ ...base, gastos_con_tarjeta: '' }, tarjetas), {
    mes_periodo: 2,
    anio_periodo: 2026,
  })
})

test('usuarios: admin por rol, propio protegido y validaciones', () => {
  assert.equal(esAdministrador({ app_metadata: { rol: 'admin' } }), true)
  const sinPermiso = [
    null,
    undefined,
    {},
    { app_metadata: {} },
    { app_metadata: { rol: 'Admin' } },
    { app_metadata: { rol: 'usuario' } },
    { app_metadata: { rol: true } },
    { app_metadata: { rol: ['admin'] } },
    { app_metadata: {}, user_metadata: { rol: 'admin' } },
  ]
  for (const usuario of sinPermiso) {
    assert.equal(esAdministrador(usuario), false, JSON.stringify(usuario))
  }
  assert.equal(esElPropioAdmin({ id: 'yo' }, 'yo'), true)
  assert.equal(esElPropioAdmin({ id: 'otro' }, 'yo'), false)
  assert.equal(validarNuevoUsuario('mal', 'Ana', '123456', '123456'), 'Escribe un email válido.')
  assert.match(validarNuevoUsuario('a@b.co', 'Ana', '123', '123') ?? '', /al menos 6/)
  assert.equal(validarNuevoUsuario('a@b.co', 'Ana', '123456', '123456'), null)
})
