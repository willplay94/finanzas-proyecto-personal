// Prueba de desmonte de IA: la app servida no debe contener chat de IA,
// monitoreo de tokens ni Edge Functions ai-*. Sin dependencias: node --test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

const archivosIA = [
  'pages/asistente.html',
  'pages/uso-ia.html',
  'js/asistente.js',
  'js/asistente-skills.js',
  'js/uso-ia-page.js',
  'js/datos-ia.js',
  'css/asistente.css',
  'css/uso-ia.css',
  'supabase/functions/ai-assistant/index.ts',
  'supabase/functions/ai-analytics/index.ts',
];

test('no existen los archivos de IA', () => {
  for (const ruta of archivosIA) {
    assert.equal(existsSync(join(raiz, ruta)), false, `sigue presente: ${ruta}`);
  }
});

test('ningun HTML/JS servido referencia IA', () => {
  const prohibidos = [
    'asistente.html',
    'uso-ia.html',
    'asistente.js',
    'asistente-skills',
    'uso-ia-page',
    'datos-ia',
    'ai-assistant',
    'ai-analytics',
    'ia_uso_tokens',
    'chat_conversaciones',
    'chat_mensajes',
    'pref-modelo-ia',
    'ai-modelo-asistente',
  ];
  const candidatos = ['index.html', 'login.html'];
  for (const dir of ['pages', 'js']) {
    for (const nombre of readdirSync(join(raiz, dir))) {
      candidatos.push(`${dir}/${nombre}`);
    }
  }
  for (const ruta of candidatos) {
    const texto = readFileSync(join(raiz, ruta), 'utf8');
    for (const cadena of prohibidos) {
      assert.equal(
        texto.includes(cadena),
        false,
        `${ruta} todavia referencia "${cadena}"`,
      );
    }
  }
});

test('la navegacion no ofrece Asistente IA ni Uso de IA', () => {
  const sidebar = readFileSync(join(raiz, 'js/sidebar.js'), 'utf8');
  assert.equal(sidebar.includes('Asistente IA'), false);
  assert.equal(sidebar.includes('Uso de IA'), false);
});
