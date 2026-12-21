import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  contarUsos,
  esCategoriaSistema,
  etiquetaUso,
  validarCambioContrasena,
  validarCategoria,
  validarNombreUsuario,
} from './categorias.ts'
import type { Categoria } from './tipos.ts'

const cat = (extra: Partial<Categoria>): Categoria => ({
  id: 'c1',
  nombre: 'Mercado',
  color: '#3B82F6',
  icono: null,
  activa: true,
  ...extra,
})

test('categorías de sistema solo en gasto y sin distinguir caso', () => {
  assert.equal(esCategoriaSistema('Gasto anual', 'gasto'), true)
  assert.equal(esCategoriaSistema(' SUSCRIPCIÓN ', 'gasto'), true)
  assert.equal(esCategoriaSistema('Mercado', 'gasto'), false)
  assert.equal(esCategoriaSistema('Gasto anual', 'ingreso'), false)
})

test('conteo de usos y etiqueta en singular/plural', () => {
  const usos = contarUsos(['Mercado', 'Mercado', null, 'Salud', ''])
  assert.equal(usos.get('Mercado'), 2)
  assert.equal(usos.get('Salud'), 1)
  assert.equal(etiquetaUso(0, 'gasto'), 'Sin uso')
  assert.equal(etiquetaUso(1, 'gasto'), '1 gasto')
  assert.equal(etiquetaUso(3, 'ingreso'), '3 ingresos')
})

test('validación de categoría: obligatoria y sin duplicados de otro id', () => {
  const existentes = [cat({}), cat({ id: 'c2', nombre: 'Salud' })]
  assert.equal(validarCategoria('  ', existentes, null), 'El nombre es obligatorio')
  assert.equal(validarCategoria('mercado', existentes, null), 'Ya existe una categoría con ese nombre')
  assert.equal(validarCategoria('Mercado', existentes, 'c1'), null)
  assert.equal(validarCategoria('Mascotas', existentes, null), null)
})

test('nombre de usuario: obligatorio y máximo 60', () => {
  assert.equal(validarNombreUsuario(''), 'Escribe tu nombre.')
  assert.equal(validarNombreUsuario('x'.repeat(61)), 'Máximo 60 caracteres.')
  assert.equal(validarNombreUsuario('William'), null)
})

test('cambio de contraseña con el orden de validaciones actual', () => {
  assert.equal(validarCambioContrasena('', 'nueva123', 'nueva123'), 'Escribe tu contraseña actual.')
  assert.match(validarCambioContrasena('actual1', '123', '123') ?? '', /al menos 6/)
  assert.match(validarCambioContrasena('actual1', 'nueva123', 'otra123') ?? '', /no coinciden/)
  assert.match(validarCambioContrasena('igual123', 'igual123', 'igual123') ?? '', /distinta/)
  assert.equal(validarCambioContrasena('actual1', 'nueva123', 'nueva123'), null)
})
