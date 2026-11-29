import assert from 'node:assert/strict'
import { test } from 'node:test'

import { decidirVista } from './vista.ts'

test('sin configurar tiene prioridad sobre cargando y sesión', () => {
  assert.equal(
    decidirVista({ supabaseConfigurado: false, cargando: true, conSesion: true }),
    'sin-configurar',
  )
  assert.equal(
    decidirVista({ supabaseConfigurado: false, cargando: false, conSesion: false }),
    'sin-configurar',
  )
})

test('configurado y cargando muestra cargando, con o sin sesión previa', () => {
  assert.equal(decidirVista({ supabaseConfigurado: true, cargando: true, conSesion: false }), 'cargando')
  assert.equal(decidirVista({ supabaseConfigurado: true, cargando: true, conSesion: true }), 'cargando')
})

test('configurado sin sesión y ya cargado muestra login', () => {
  assert.equal(decidirVista({ supabaseConfigurado: true, cargando: false, conSesion: false }), 'login')
})

test('configurado con sesión y ya cargado muestra app', () => {
  assert.equal(decidirVista({ supabaseConfigurado: true, cargando: false, conSesion: true }), 'app')
})
