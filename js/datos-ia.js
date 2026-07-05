// ==================== DATOS-IA — capa de datos pura para tokens de IA ====================
// Extracción sin DOM de la lógica numérica que vivía en js/uso-ia-page.js.
// Lee la tabla `ia_uso_tokens` (registrada por el Edge Function ai-assistant en cada interacción)
// y expone resúmenes, desgloses por modelo/mes y un proxy de las ventanas de Ollama.
//
// Convenciones respetadas (ver AGENTS.md):
//  - RLS habilitado: toda query incluye .eq('user_id', CONFIG.USER_ID).
//  - Paleta consistente con js/graficos.js y uso-ia-page.js.
//
// Extracción fiel de uso-ia-page.js: los nombres internos (filas, map, etc.) se mantienen.

const MESES_USO_DIA = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const MES_CORTO_DIA = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

// Paleta de gráficos (consistente con js/graficos.js y uso-ia-page.js).
const USO_PALETTE_DIA = ['#3B82F6', '#A78BFA', '#10B981', '#F59E0B', '#F43F5E', '#1D4ED8', '#93C5FD', '#52525B'];

// Estado del módulo (cache en memoria; Supabase es la fuente de verdad).
let _filasUso = [];        // filas de ia_uso_tokens
let _cargadoUso = false;   // flag de cache cargada

// ==================== CARGA Y CACHE ====================

/**
 * Carga las filas de `ia_uso_tokens` del usuario y las cachea en memoria.
 *
 * Cache stale: la cache se reutiliza entre llamadas sin `force`, por lo que un
 * renderer que se monta sobre una página ya visitada puede recibir datos
 * desactualizados. El renderer DEBE llamar con `{ force: true }` al montar la
 * página (p. ej. en el init de la página de uso de IA) para garantizar datos
 * frescos; las llamadas posteriores dentro de la misma sesión pueden omitirlo.
 *
 * @param {{force?: boolean}} [opts] - `force: true` ignora la cache y recarga.
 * @returns {Promise<void>}
 */
async function cargarUsoTokens({ force = false } = {}) {
  if (_cargadoUso && !force) return;
  try {
    const { data, error } = await db.from('ia_uso_tokens')
      .select('created_at, modelo, tokens_input, tokens_output, tokens_total')
      .eq('user_id', CONFIG.USER_ID)
      .order('created_at', { ascending: false });
    if (error) throw error;
    _filasUso = data || [];
    _cargadoUso = true;
  } catch (err) {
    console.error('No se pudo cargar el uso de IA (datos-ia):', err);
    _filasUso = [];
    _cargadoUso = false;
    throw err;
  }
}

function invalidarCacheUso() {
  _cargadoUso = false;
  _filasUso = [];
}

// ==================== RESUMEN ====================

function obtenerResumenUso() {
  const filas = _filasUso;
  const tIn = filas.reduce((s, f) => s + Number(f.tokens_input || 0), 0);
  const tOut = filas.reduce((s, f) => s + Number(f.tokens_output || 0), 0);
  return {
    interacciones: filas.length,
    tokensTotal: tIn + tOut,
    tokensInput: tIn,
    tokensOutput: tOut,
  };
}

// ==================== POR MES ====================

// Tokens de entrada vs salida por mes (cronológico ascendente, últimos n meses).
function obtenerTokensPorMes(n = 12) {
  const map = {};
  _filasUso.forEach(f => {
    const d = new Date(f.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const m = map[key] || (map[key] = { in: 0, out: 0, mo: d.getMonth(), y: d.getFullYear() });
    m.in += Number(f.tokens_input || 0);
    m.out += Number(f.tokens_output || 0);
  });
  const keys = Object.keys(map).sort().slice(-n); // cronológico ascendente, últimos n
  return {
    labels: keys.map(k => `${MES_CORTO_DIA[map[k].mo]} ${String(map[k].y).slice(2)}`),
    entrada: keys.map(k => map[k].in),
    salida: keys.map(k => map[k].out),
  };
}

// ==================== POR MODELO ====================

// Tokens totales por modelo. Devuelve [{label, value, color}] ordenado desc por value.
function obtenerTokensPorModelo() {
  const agg = {};
  _filasUso.forEach(f => {
    const k = f.modelo || '—';
    const a = agg[k] || (agg[k] = { tokens: 0, inter: 0 });
    a.tokens += Number(f.tokens_total || 0);
    a.inter += 1;
  });
  return Object.entries(agg)
    .sort((a, b) => b[1].tokens - a[1].tokens)
    .map(([label, a], i) => ({ label, value: a.tokens, color: USO_PALETTE_DIA[i % USO_PALETTE_DIA.length] }));
}

// Interacciones por modelo. Devuelve [{label, value, color}] ordenado desc por value.
function obtenerInteraccionesPorModelo() {
  const agg = {};
  _filasUso.forEach(f => {
    const k = f.modelo || '—';
    const a = agg[k] || (agg[k] = { tokens: 0, inter: 0 });
    a.tokens += Number(f.tokens_total || 0);
    a.inter += 1;
  });
  return Object.entries(agg)
    .sort((a, b) => b[1].inter - a[1].inter)
    .map(([label, a], i) => ({ label, value: a.inter, color: USO_PALETTE_DIA[i % USO_PALETTE_DIA.length] }));
}

// ==================== VENTANAS DE CUPO ====================

// Proxy de las ventanas de reseteo de Ollama (sesión 5 h / semanal 7 d). Medición nuestra.
function obtenerVentanasCupo() {
  const ahora = Date.now();
  const desde5h = ahora - 5 * 3600 * 1000;
  const desde7d = ahora - 7 * 86400 * 1000;
  const recientes = (desde) => _filasUso.filter(f => new Date(f.created_at).getTime() >= desde);
  const sumaTotal = (arr) => arr.reduce((s, f) => s + Number(f.tokens_total || 0), 0);

  const r5 = recientes(desde5h);
  const r7 = recientes(desde7d);
  return {
    sesion5h: { tokens: sumaTotal(r5), interacciones: r5.length },
    semanal7d: { tokens: sumaTotal(r7), interacciones: r7.length },
  };
}

// ==================== TABLAS ====================

// Consumo por modelo: interacciones, tokens entrada/salida y total. Orden desc por total.
function obtenerTablaPorModelo() {
  const agg = {};
  _filasUso.forEach(f => {
    const k = f.modelo || '—';
    const a = agg[k] || (agg[k] = { inter: 0, in: 0, out: 0 });
    a.inter++; a.in += Number(f.tokens_input || 0); a.out += Number(f.tokens_output || 0);
  });
  return Object.entries(agg)
    .map(([modelo, a]) => ({ modelo, interacciones: a.inter, tokensIn: a.in, tokensOut: a.out, total: a.in + a.out }))
    .sort((a, b) => b.total - a.total);
}

// Consumo por mes (mes más reciente primero).
function obtenerTablaPorMes() {
  const map = {};
  _filasUso.forEach(f => {
    const d = new Date(f.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const m = map[key] || (map[key] = { label: `${MESES_USO_DIA[d.getMonth()]} ${d.getFullYear()}`, inter: 0, in: 0, out: 0 });
    m.inter++; m.in += Number(f.tokens_input || 0); m.out += Number(f.tokens_output || 0);
  });
  return Object.entries(map)
    .map(([, m]) => ({ mes: m.label, interacciones: m.inter, tokensIn: m.in, tokensOut: m.out, total: m.in + m.out }))
    .sort((a, b) => b.mes.localeCompare(a.mes));
}

// ==================== EXPORT GLOBAL ====================

window.DatosIA = {
  // Carga y cache
  cargarUsoTokens,
  invalidarCacheUso,
  // Resumen
  obtenerResumenUso,
  // Por mes
  obtenerTokensPorMes,
  // Por modelo
  obtenerTokensPorModelo,
  obtenerInteraccionesPorModelo,
  // Ventanas de cupo
  obtenerVentanasCupo,
  // Tablas
  obtenerTablaPorModelo,
  obtenerTablaPorMes,
};