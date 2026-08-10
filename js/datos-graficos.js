// ==================== DATOS-GRAFICOS — capa de datos pura para gráficos ====================
// Extracción sin DOM de la lógica numérica que vivía en js/analytics.js.
// Esta capa NO toca el DOM: solo carga, cachea y calcula. Los renderers consumen aquí.
//
// Convenciones respetadas (ver AGENTS.md):
//  - calcularPeriodo() y parsearCuotas() de js/utils.js son canónicos.
//  - Categorías del sistema ("Gasto anual", "suscripciones") son load-bearing: no se renombran.
//  - RLS habilitado: toda query incluye .eq('user_id', CONFIG.USER_ID).
//  - formatearMoneda() y colorCategoria() de js/utils.js son los formatters canónicos.
//
// Esta capa NO reescribe lógica: es una extracción fiel de analytics.js. Los nombres internos
// (periodosAn_dg, gastosAn_dg, etc.) se mantienen para facilitar la refactorización posterior.

const PERIODOS_CARGA_DG = 24;   // ventana máxima de históricos (charts de línea)
const PERIODOS_CALC_DG = 12;    // ventana de cálculo para tops, recurrentes, promedios

const MES_CORTO_DG = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

// Estado del módulo (cache en memoria; Supabase es la fuente de verdad).
// Sufijo _dg para evitar colisión con las variables homónimas de analytics.js
// (que aún conviven en el mismo scope global hasta la refactorización).
let periodosAn_dg = [];        // [{anio, mes, key, label}] en orden cronológico
let gastosAn_dg = [];          // gastos de esos períodos
let ingresosAn_dg = [];        // ingresos de esos períodos
let configFijosAn_dg = [];     // config_gastos_fijos
let configIngresosAn_dg = [];  // config_ingresos_fijos
let _cargadoDG = false;     // flag de cache cargada
let _nCargadoDG = 0;        // ventana con la que se cargó (para invalidar si cambia)

// ==================== HELPERS INTERNOS ====================

function _clavePeriodo(anio, mes) {
  return `${anio}-${String(mes).padStart(2, '0')}`;
}

// Normaliza nombres de gasto para agruparlos: minúsculas, sin acentos, espacios colapsados.
function _normalizarNombre(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ').trim();
}

function _gastosDePeriodo(p) {
  return gastosAn_dg.filter(g => g.anio_periodo === p.anio && g.mes_periodo === p.mes);
}

function _ingresosDePeriodo(p) {
  return ingresosAn_dg.filter(i => i.anio_periodo === p.anio && i.mes_periodo === p.mes);
}

function _sumaMontos(arr) {
  return arr.reduce((s, r) => s + Number(r.monto || 0), 0);
}

function _ultimosPeriodos(n) {
  return periodosAn_dg.slice(-n);
}

function _periodoActivo() {
  return periodosAn_dg[periodosAn_dg.length - 1];
}

// Resuelve el argumento `periodo | periodos` a un array de objetos {anio, mes, ...}.
// Acepta:
//  - objeto período {anio, mes, key, label}
//  - string key "YYYY-MM"
//  - array de cualquiera de los anteriores
function _resolverPeriodos(arg) {
  if (Array.isArray(arg)) {
    return arg.flatMap(_resolverPeriodos);
  }
  if (arg == null) return [];
  if (typeof arg === 'string') {
    const [anio, mes] = arg.split('-').map(Number);
    if (!anio || !mes) return [];
    return [{ anio, mes, key: arg, label: `${MES_CORTO_DG[mes - 1]} ${String(anio).slice(2)}` }];
  }
  if (typeof arg === 'object' && arg.anio != null && arg.mes != null) {
    return [arg];
  }
  return [];
}

// ==================== CARGA Y CACHE ====================

async function cargarDatosHistoricos(n = PERIODOS_CARGA_DG, { force = false } = {}) {
  // Reutiliza cache si ya está cargado con la misma ventana y no se fuerza recarga.
  if (_cargadoDG && !force && _nCargadoDG === n) return periodosAn_dg.slice();

  try {
    const { data: periodos, error } = await db.from('periodos')
      .select('anio, mes')
      .eq('user_id', CONFIG.USER_ID)
      .order('anio', { ascending: false })
      .order('mes', { ascending: false })
      .limit(n);
    if (error) throw error;
    if (!periodos || !periodos.length) {
      periodosAn_dg = []; gastosAn_dg = []; ingresosAn_dg = []; configFijosAn_dg = []; configIngresosAn_dg = [];
      _cargadoDG = true; _nCargadoDG = n;
      return [];
    }

    periodosAn_dg = periodos.reverse().map(p => ({
      anio: p.anio, mes: p.mes,
      key: _clavePeriodo(p.anio, p.mes),
      label: `${MES_CORTO_DG[p.mes - 1]} ${String(p.anio).slice(2)}`,
    }));

    const anios = [...new Set(periodosAn_dg.map(p => p.anio))];
    const keys = new Set(periodosAn_dg.map(p => p.key));

    const [gastosRes, ingresosRes, cfgGastosRes, cfgIngresosRes] = await Promise.all([
      db.from('gastos')
        .select('nombre, monto, tipo_de_gasto, gasto_fijo_variable, gastos_con_tarjeta, cuotas, recaudado_pagado, fecha_gasto, mes_periodo, anio_periodo, gasto_anual_id')
        .eq('user_id', CONFIG.USER_ID)
        .in('anio_periodo', anios),
      db.from('ingresos')
        .select('nombre, monto, tipo_de_ingreso, ingreso_fijo_variable, mes_periodo, anio_periodo')
        .eq('user_id', CONFIG.USER_ID)
        .in('anio_periodo', anios),
      db.from('config_gastos_fijos')
        .select('nombre, monto, tipo_de_gasto, cuotas')
        .eq('user_id', CONFIG.USER_ID),
      db.from('config_ingresos_fijos')
        .select('nombre, monto, tipo_de_ingreso')
        .eq('user_id', CONFIG.USER_ID),
    ]);

    const enVentana = r => keys.has(_clavePeriodo(r.anio_periodo, r.mes_periodo));
    gastosAn_dg = (gastosRes.data || []).filter(enVentana);
    ingresosAn_dg = (ingresosRes.data || []).filter(enVentana);
    configFijosAn_dg = cfgGastosRes.data || [];
    configIngresosAn_dg = cfgIngresosRes.data || [];
    _cargadoDG = true;
    _nCargadoDG = n;
    return periodosAn_dg.slice();
  } catch (err) {
    console.error('Error cargando datos históricos (datos-graficos):', err);
    periodosAn_dg = []; gastosAn_dg = []; ingresosAn_dg = []; configFijosAn_dg = []; configIngresosAn_dg = [];
    _cargadoDG = false; _nCargadoDG = 0;
    throw err;
  }
}

function invalidarCacheHistoricos() {
  _cargadoDG = false;
  _nCargadoDG = 0;
  periodosAn_dg = []; gastosAn_dg = []; ingresosAn_dg = []; configFijosAn_dg = []; configIngresosAn_dg = [];
}

// ==================== SERIE TEMPORAL ====================

// Serie mensual: una fila por período con totales y tasa de ahorro.
// n: número de períodos recientes a devolver (por defecto 12).
// El acumulado se calcula sobre TODOS los períodos cargados (no solo la ventana
// solicitada) y luego se recorta con slice(-n), de forma que el acumulado de la
// primera fila devuelta refleje el histórico previo y no se reinicie en 0.
function obtenerSerieMensual(n = PERIODOS_CALC_DG) {
  let acumulado = 0;
  const full = periodosAn_dg.map(p => {
    const ing = _sumaMontos(_ingresosDePeriodo(p));
    const gas = _sumaMontos(_gastosDePeriodo(p));
    const bal = ing - gas;
    acumulado += bal;
    return {
      anio: p.anio, mes: p.mes, key: p.key, label: p.label,
      ingresos: ing, gastos: gas, balance: bal,
      acumulado, tasaAhorro: ing > 0 ? (bal / ing) * 100 : null,
    };
  });
  return full.slice(-n);
}

// ==================== CATEGORÍAS ====================

// Totales por categoría para uno o varios períodos. Devuelve [{label, value, color}].
// top > 0 recorta a las `top` categorías más altas. Orden descendente por value.
function obtenerGastosPorCategoria(periodo, { top = 0 } = {}) {
  const periodos = _resolverPeriodos(periodo);
  const map = {};
  periodos.forEach(p => {
    _gastosDePeriodo(p).forEach(g => {
      const k = g.tipo_de_gasto || 'Sin categoría';
      map[k] = (map[k] || 0) + Number(g.monto || 0);
    });
  });
  let entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
  if (top > 0) entries = entries.slice(0, top);
  return entries.map(([label, value], i) => ({ label, value, color: colorCategoria(i) }));
}

// Ranking de categorías (12m por defecto) con actual vs anterior y delta.
function obtenerRankingCategorias(n = PERIODOS_CALC_DG, top = 5) {
  const ultN = _ultimosPeriodos(n);
  if (!ultN.length) return [];
  const totales = {};
  ultN.forEach(p => {
    _gastosDePeriodo(p).forEach(g => {
      const k = g.tipo_de_gasto || 'Sin categoría';
      totales[k] = (totales[k] || 0) + Number(g.monto || 0);
    });
  });
  const actual = _periodoActivo();
  const anterior = periodosAn_dg.length >= 2 ? periodosAn_dg[periodosAn_dg.length - 2] : null;
  const catActual = {}; const catAnterior = {};
  if (actual) _gastosDePeriodo(actual).forEach(g => {
    const k = g.tipo_de_gasto || 'Sin categoría'; catActual[k] = (catActual[k] || 0) + Number(g.monto || 0);
  });
  if (anterior) _gastosDePeriodo(anterior).forEach(g => {
    const k = g.tipo_de_gasto || 'Sin categoría'; catAnterior[k] = (catAnterior[k] || 0) + Number(g.monto || 0);
  });

  return Object.entries(totales).sort((a, b) => b[1] - a[1]).slice(0, top).map(([cat, total], i) => {
    const cur = catActual[cat] || 0;
    const prev = catAnterior[cat] || 0;
    let deltaPct = null;
    let esNuevo = false;
    if (anterior) {
      if (prev === 0 && cur > 0) esNuevo = true;
      else if (prev > 0 && cur !== prev) deltaPct = ((cur - prev) / prev) * 100;
    }
    return {
      label: cat, value: total, color: colorCategoria(i),
      promedio: total / ultN.length, actual: cur, anterior: prev,
      deltaPct, esNuevo,
    };
  });
}

// Barras apiladas: top categorías por mes (últimos nMeses), el resto agrupado en "Otras".
function obtenerBarrasApiladasCategorias(nMeses = 6, top = 6) {
  const periodos = _ultimosPeriodos(nMeses);
  if (!periodos.length) return { labels: [], datasets: [] };

  const totales = {};
  periodos.forEach(p => {
    _gastosDePeriodo(p).forEach(g => {
      const k = g.tipo_de_gasto || 'Sin categoría';
      totales[k] = (totales[k] || 0) + Number(g.monto || 0);
    });
  });
  const topCats = Object.entries(totales).sort((a, b) => b[1] - a[1]).slice(0, top).map(e => e[0]);

  const datasets = topCats.map((cat, i) => ({
    label: cat,
    data: periodos.map(p => _sumaMontos(_gastosDePeriodo(p).filter(g => (g.tipo_de_gasto || 'Sin categoría') === cat))),
    color: colorCategoria(i),
  }));
  const otras = periodos.map(p => _sumaMontos(_gastosDePeriodo(p).filter(g => !topCats.includes(g.tipo_de_gasto || 'Sin categoría'))));
  if (otras.some(v => v > 0)) {
    datasets.push({ label: 'Otras', data: otras, color: '#52525B' });
  }
  return { labels: periodos.map(p => p.label), datasets };
}

// ==================== DISTRIBUCIONES DEL PERÍODO ACTUAL ====================

// Tarjeta vs efectivo para un período. Devuelve [{label, value, color}].
function obtenerTarjetaVsEfectivo(periodo) {
  const periodos = _resolverPeriodos(periodo);
  let tarjeta = 0, efectivo = 0;
  periodos.forEach(p => {
    _gastosDePeriodo(p).forEach(g => {
      if (g.gastos_con_tarjeta) tarjeta += Number(g.monto || 0);
      else efectivo += Number(g.monto || 0);
    });
  });
  return [
    { label: 'Tarjeta', value: tarjeta, color: '#3B82F6' },
    { label: 'Efectivo', value: efectivo, color: '#A78BFA' },
  ];
}

// Fijo vs variable para un período. Devuelve [{label, value, color}].
function obtenerFijoVsVariable(periodo) {
  const periodos = _resolverPeriodos(periodo);
  let fijos = 0, variables = 0;
  periodos.forEach(p => {
    _gastosDePeriodo(p).forEach(g => {
      if (g.gasto_fijo_variable === 'Fijo') fijos += Number(g.monto || 0);
      else variables += Number(g.monto || 0);
    });
  });
  return [
    { label: 'Fijos', value: fijos, color: '#3B82F6' },
    { label: 'Variables', value: variables, color: '#A78BFA' },
  ];
}

// ==================== KPIs (analytics) ====================

function obtenerKPIsAnalytics() {
  const serie = obtenerSerieMensual(PERIODOS_CALC_DG);
  const ultimos12 = serie.slice(-PERIODOS_CALC_DG);

  // 1. Balance proyectado del próximo mes = ingresos fijos config − (gastos fijos config + promedio variables 3m)
  const ingFijos = _sumaMontos(configIngresosAn_dg);
  const gasFijos = _sumaMontos(configFijosAn_dg);
  const ult3 = _ultimosPeriodos(3);
  const promVariables = ult3.length
    ? ult3.reduce((s, p) => s + _sumaMontos(_gastosDePeriodo(p).filter(g => g.gasto_fijo_variable === 'Variable')), 0) / ult3.length
    : 0;
  const proyeccion = ingFijos - (gasFijos + promVariables);
  const suficienteHistoria = periodosAn_dg.length >= 3;

  // 2. Tasa de ahorro promedio (12m)
  const conTasa = ultimos12.filter(s => s.tasaAhorro !== null);
  const tasaAhorroProm = conTasa.length ? conTasa.reduce((s, x) => s + x.tasaAhorro, 0) / conTasa.length : null;

  // 3. Promedio de gasto mensual
  const conMovimiento = ultimos12.filter(s => s.gastos > 0);
  const gastoPromMensual = conMovimiento.length ? conMovimiento.reduce((s, x) => s + x.gastos, 0) / conMovimiento.length : 0;

  // 4. Categoría líder (12m)
  const porCat = {};
  _ultimosPeriodos(PERIODOS_CALC_DG).forEach(p => {
    _gastosDePeriodo(p).forEach(g => {
      const k = g.tipo_de_gasto || 'Sin categoría';
      porCat[k] = (porCat[k] || 0) + Number(g.monto || 0);
    });
  });
  const liderEntry = Object.entries(porCat).sort((a, b) => b[1] - a[1])[0];
  const categoriaLider = liderEntry ? { label: liderEntry[0], value: liderEntry[1] } : null;

  return {
    proyeccion: {
      valor: proyeccion,
      ingresosFijos: ingFijos,
      gastosFijos: gasFijos,
      promVariables,
      suficienteHistoria,
    },
    tasaAhorroProm,
    gastoPromMensual,
    categoriaLider,
  };
}

// ==================== TABLAS ====================

// Comparativa mes actual vs anterior por categoría. null si hay <2 períodos.
function obtenerComparativa() {
  if (periodosAn_dg.length < 2) return null;
  const actual = periodosAn_dg[periodosAn_dg.length - 1];
  const anterior = periodosAn_dg[periodosAn_dg.length - 2];
  const catActual = {}; const catAnterior = {};
  _gastosDePeriodo(actual).forEach(g => {
    const k = g.tipo_de_gasto || 'Sin categoría'; catActual[k] = (catActual[k] || 0) + Number(g.monto || 0);
  });
  _gastosDePeriodo(anterior).forEach(g => {
    const k = g.tipo_de_gasto || 'Sin categoría'; catAnterior[k] = (catAnterior[k] || 0) + Number(g.monto || 0);
  });
  const cats = [...new Set([...Object.keys(catActual), ...Object.keys(catAnterior)])]
    .map(c => ({ cat: c, cur: catActual[c] || 0, prev: catAnterior[c] || 0 }))
    .sort((a, b) => b.cur - a.cur);
  return cats.map(({ cat, cur, prev }, i) => {
    const delta = cur - prev;
    let deltaPct = null;
    let esNuevo = false;
    if (prev === 0 && cur > 0) esNuevo = true;
    else if (prev > 0 && delta !== 0) deltaPct = (delta / prev) * 100;
    return { cat, color: colorCategoria(i), cur, prev, deltaPct, esNuevo };
  });
}

// Tabla histórica: recientes primero.
function obtenerHistorico(n = PERIODOS_CALC_DG) {
  return obtenerSerieMensual(n).slice().reverse();
}

// Top N gastos individuales por monto (últimos n períodos). Devuelve filas crudas ordenadas desc.
function obtenerTopGastos(n = PERIODOS_CALC_DG, top = 10) {
  const keys = new Set(_ultimosPeriodos(n).map(p => p.key));
  return gastosAn_dg
    .filter(g => keys.has(_clavePeriodo(g.anio_periodo, g.mes_periodo)))
    .sort((a, b) => Number(b.monto) - Number(a.monto))
    .slice(0, top)
    .map(g => ({
      nombre: g.nombre,
      monto: Number(g.monto),
      categoria: g.tipo_de_gasto || 'Sin categoría',
      cuotas: g.cuotas || null,
      mes: MES_CORTO_DG[g.mes_periodo - 1],
      anio: g.anio_periodo,
      label: `${MES_CORTO_DG[g.mes_periodo - 1]} ${String(g.anio_periodo).slice(2)}`,
    }));
}

// ==================== ANÁLISIS DE GASTOS ====================

// Agrupa el histórico por nombre normalizado. Base para recurrentes y hormiga.
function _gruposPorNombre() {
  const keys = new Set(_ultimosPeriodos(PERIODOS_CALC_DG).map(p => p.key));
  const map = {};
  gastosAn_dg
    .filter(g => keys.has(_clavePeriodo(g.anio_periodo, g.mes_periodo)))
    .forEach(g => {
      const k = _normalizarNombre(g.nombre);
      if (!k) return;
      const grp = map[k] || (map[k] = { nombre: g.nombre, items: [], periodos: new Set(), conCuotas: false });
      grp.items.push(g);
      grp.periodos.add(_clavePeriodo(g.anio_periodo, g.mes_periodo));
      if (g.cuotas) grp.conCuotas = true;
    });
  return Object.values(map).map(grp => {
    const total = _sumaMontos(grp.items);
    return { ...grp, total, count: grp.items.length, meses: grp.periodos.size, promedio: total / grp.items.length };
  });
}

// Tendencia de precio de un grupo: promedio en su primer mes vs su último mes.
function _tendenciaGrupo(grp) {
  const porMes = {};
  grp.items.forEach(g => {
    const k = _clavePeriodo(g.anio_periodo, g.mes_periodo);
    (porMes[k] = porMes[k] || []).push(Number(g.monto || 0));
  });
  const keys = Object.keys(porMes).sort();
  if (keys.length < 2) return null;
  const prom = arr => arr.reduce((s, v) => s + v, 0) / arr.length;
  const primero = prom(porMes[keys[0]]);
  const ultimo = prom(porMes[keys[keys.length - 1]]);
  if (primero === 0) return null;
  return ((ultimo - primero) / primero) * 100;
}

// Recurrentes: mismo nombre en ≥minMeses meses distintos.
function obtenerRecurrentes({ minMeses = 3, top = 15 } = {}) {
  return _gruposPorNombre()
    .filter(g => g.meses >= minMeses)
    .sort((a, b) => b.total - a.total)
    .slice(0, top)
    .map(g => ({
      nombre: g.nombre,
      meses: g.meses,
      promedio: g.promedio,
      total: g.total,
      tendenciaPct: _tendenciaGrupo(g),
      conCuotas: g.conCuotas,
    }));
}

// Gastos hormiga: pequeños pero frecuentes; umbral = 5% del gasto mensual promedio.
function obtenerHormiga({ top = 10 } = {}) {
  const serie = obtenerSerieMensual(PERIODOS_CALC_DG).filter(s => s.gastos > 0);
  const promMensual = serie.length ? serie.reduce((s, x) => s + x.gastos, 0) / serie.length : 0;
  const umbral = promMensual * 0.05;
  return _gruposPorNombre()
    .filter(g => g.count >= 5 && g.promedio > 0 && g.promedio <= umbral && !g.conCuotas)
    .sort((a, b) => b.total - a.total)
    .slice(0, top)
    .map(g => ({ nombre: g.nombre, count: g.count, promedio: g.promedio, total: g.total }));
}

// Gastos inusuales del período activo: monto > 1.5× la mediana histórica de su categoría,
// con un piso absoluto de $20.000 COP sobre la mediana para evitar desvíos triviales.
function obtenerInusuales() {
  const activo = _periodoActivo();
  if (!activo) return [];
  const anteriores = periodosAn_dg.slice(0, -1);
  if (anteriores.length < 2) return [];

  const keyActivo = activo.key;
  const histPorCat = {};
  const nombresVistos = new Set();
  gastosAn_dg.forEach(g => {
    const k = _clavePeriodo(g.anio_periodo, g.mes_periodo);
    if (k === keyActivo) return;
    const cat = g.tipo_de_gasto || 'Sin categoría';
    const h = histPorCat[cat] || (histPorCat[cat] = { montos: [], meses: new Set() });
    h.montos.push(Number(g.monto || 0));
    h.meses.add(k);
    nombresVistos.add(_normalizarNombre(g.nombre));
  });

  // Mediana de los montos individuales históricos de una categoría.
  const mediana = montos => {
    if (!montos.length) return 0;
    const ordenados = [...montos].sort((a, b) => a - b);
    const mid = Math.floor(ordenados.length / 2);
    return ordenados.length % 2
      ? ordenados[mid]
      : (ordenados[mid - 1] + ordenados[mid]) / 2;
  };

  return _gastosDePeriodo(activo)
    .map(g => {
      const cat = g.tipo_de_gasto || 'Sin categoría';
      const h = histPorCat[cat];
      if (!h || h.meses.size < 2 || h.montos.length === 0) return null;
      const medCat = mediana(h.montos);
      const monto = Number(g.monto);
      // Umbral 1.5× la mediana + piso absoluto de $20.000 COP sobre la mediana.
      if (medCat <= 0 || monto <= medCat * 1.5 || (monto - medCat) < 20000) return null;
      return {
        nombre: g.nombre,
        categoria: cat,
        monto,
        medianaCategoria: medCat,
        desvioPct: ((monto / medCat) - 1) * 100,
        esNuevo: !nombresVistos.has(_normalizarNombre(g.nombre)),
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.desvioPct - a.desvioPct)
    .slice(0, 10);
}

// Compromiso futuro: cuánto ya está comprometido en cuotas para los próximos 6 meses.
function obtenerCuotasFuturas() {
  const conCuotas = configFijosAn_dg
    .map(c => ({ ...c, parsed: parsearCuotas(c.cuotas) }))
    .filter(c => c.parsed && c.parsed.total > c.parsed.actual);

  const activo = _periodoActivo();
  const meses = [];
  for (let m = 1; m <= 6; m++) {
    let mes = (activo ? activo.mes : new Date().getMonth() + 1) + m;
    let anio = activo ? activo.anio : new Date().getFullYear();
    while (mes > 12) { mes -= 12; anio++; }
    const aplican = conCuotas.filter(c => (c.parsed.total - c.parsed.actual) >= m);
    meses.push({
      label: `${MES_CORTO_DG[mes - 1]} ${String(anio).slice(2)}`,
      total: _sumaMontos(aplican),
      count: aplican.length,
    });
  }
  const deudaPendiente = conCuotas.reduce((s, c) => s + Number(c.monto || 0) * (c.parsed.total - c.parsed.actual), 0);
  return {
    meses, // mantener por si se usa en otro lado (obtenerAgregadosIA lo usa)
    deudaPendiente,
    activas: conCuotas.length,
    detalle: conCuotas.map(c => ({
      nombre: c.nombre,
      montoMensual: Number(c.monto || 0),
      cuotaActual: c.parsed.actual,
      cuotaTotal: c.parsed.total,
      mesesRestantes: c.parsed.total - c.parsed.actual,
      pendienteTotal: Number(c.monto || 0) * (c.parsed.total - c.parsed.actual),
    })),
  };
}

// ==================== IA AGREGADOS ====================

// Agregados compactos para el modo insights: la IA interpreta, no calcula.
// Mismo shape que construirAgregadosIA() de analytics.js.
function obtenerAgregadosIA() {
  const serie = obtenerSerieMensual(PERIODOS_CALC_DG);
  const ult12 = _ultimosPeriodos(PERIODOS_CALC_DG);
  const r0 = n => Math.round(Number(n || 0));

  const totalesCat = {};
  ult12.forEach(p => {
    _gastosDePeriodo(p).forEach(g => {
      const k = g.tipo_de_gasto || 'Sin categoría';
      totalesCat[k] = (totalesCat[k] || 0) + Number(g.monto || 0);
    });
  });
  const topCategorias = Object.entries(totalesCat)
    .sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([cat, total]) => ({ categoria: cat, total_12m: r0(total) }));

  const grupos = _gruposPorNombre();
  const recurrentes = grupos.filter(g => g.meses >= 3).sort((a, b) => b.total - a.total).slice(0, 8)
    .map(g => {
      const t = _tendenciaGrupo(g);
      return { nombre: g.nombre, meses: g.meses, promedio: r0(g.promedio), total: r0(g.total), tendencia_pct: t === null ? null : Math.round(t) };
    });

  const serieGastos = serie.filter(s => s.gastos > 0);
  const promMensual = serieGastos.length ? serieGastos.reduce((s, x) => s + x.gastos, 0) / serieGastos.length : 0;
  const hormiga = grupos
    .filter(g => g.count >= 5 && g.promedio > 0 && g.promedio <= promMensual * 0.05 && !g.conCuotas)
    .sort((a, b) => b.total - a.total).slice(0, 5)
    .map(g => ({ nombre: g.nombre, veces: g.count, total: r0(g.total) }));

  const inusuales = obtenerInusuales().slice(0, 5)
    .map(u => ({ nombre: u.nombre, categoria: u.categoria, monto: r0(u.monto), desvio_pct: Math.round(u.desvioPct) }));

  const cuotas = obtenerCuotasFuturas();
  const conTasa = serie.filter(s => s.tasaAhorro !== null);

  return {
    periodo_activo: _periodoActivo()?.key,
    serie_mensual: serie.map(s => ({ periodo: s.key, ingresos: r0(s.ingresos), gastos: r0(s.gastos), balance: r0(s.balance) })),
    tasa_ahorro_promedio_pct: conTasa.length ? Math.round(conTasa.reduce((s, x) => s + x.tasaAhorro, 0) / conTasa.length) : null,
    top_categorias: topCategorias,
    recurrentes_por_nombre: recurrentes,
    gastos_hormiga: hormiga,
    gastos_inusuales_mes_activo: inusuales,
    cuotas_futuras: {
      deuda_pendiente_total: r0(cuotas.deudaPendiente),
      proximos_meses: cuotas.meses.map(m => ({ mes: m.label, comprometido: r0(m.total) })),
    },
  };
}

// ==================== EXPORT GLOBAL ====================

window.DatosGraficos = {
  // Carga y cache
  cargarDatosHistoricos,
  invalidarCacheHistoricos,
  // Serie temporal
  obtenerSerieMensual,
  // Categorías
  obtenerGastosPorCategoria,
  obtenerRankingCategorias,
  obtenerBarrasApiladasCategorias,
  // Distribuciones del período actual
  obtenerTarjetaVsEfectivo,
  obtenerFijoVsVariable,
  // KPIs
  obtenerKPIsAnalytics,
  // Tablas
  obtenerComparativa,
  obtenerHistorico,
  obtenerTopGastos,
  // Análisis de gastos
  obtenerRecurrentes,
  obtenerHormiga,
  obtenerInusuales,
  obtenerCuotasFuturas,
  // IA agregados
  obtenerAgregadosIA,
};