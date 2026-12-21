import assert from 'node:assert/strict'
import { test } from 'node:test'

import { hashDePantalla, pantallaDeHash, tituloDePantalla } from './navegacion.ts'

test('un hash válido abre su pantalla, con o sin barra', () => {
  assert.equal(pantallaDeHash('#/fijos', false), 'fijos')
  assert.equal(pantallaDeHash('#tarjetas', false), 'tarjetas')
  assert.equal(pantallaDeHash('#/analytics?x=1', false), 'analytics')
})

test('hash vacío o desconocido cae en el Dashboard', () => {
  assert.equal(pantallaDeHash('', false), 'dashboard')
  assert.equal(pantallaDeHash('#', true), 'dashboard')
  assert.equal(pantallaDeHash('#/no-existe', true), 'dashboard')
})

test('Usuarios solo es accesible para administradores', () => {
  assert.equal(pantallaDeHash('#/usuarios', false), 'dashboard')
  assert.equal(pantallaDeHash('#/usuarios', true), 'usuarios')
})

test('hash y título de cada pantalla', () => {
  assert.equal(hashDePantalla('anuales'), '#/anuales')
  assert.equal(tituloDePantalla('fijos'), 'Elementos fijos · Finanzas Personales')
  assert.equal(pantallaDeHash(hashDePantalla('deuda'), false), 'deuda')
})

test('Sistema de diseño solo es accesible para administradores', () => {
  assert.equal(pantallaDeHash('#/sistema-diseno', false), 'dashboard')
  assert.equal(pantallaDeHash('#/sistema-diseno', true), 'sistema-diseno')
  assert.equal(hashDePantalla('sistema-diseno'), '#/sistema-diseno')
  assert.equal(tituloDePantalla('sistema-diseno'), 'Sistema de diseño · Finanzas Personales')
})
