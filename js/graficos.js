// ==================== Charts (paleta Obsidian + Azul) ====================
// Renderers del dashboard. Consumen la capa de datos js/datos-graficos.js y
// los builders SVG de js/charts-builders.js (window.PChart).
// Chart.js se mantiene cargado (lo usan otras páginas: analytics, uso-ia).

const CHART_PALETTE = {
  blue:     '#3B82F6',
  blueDeep: '#1D4ED8',
  blueIce:  '#93C5FD',
  green:    '#10B981',
  red:      '#F43F5E',
  orange:   '#F59E0B',
  purple:   '#A78BFA',
  teal:     '#2DD4BF',
  yellow:   '#FACC15',
  muted:    '#52525B',
};

// Defaults work for both dark and light modes (mid-gray reads on both backgrounds).
if (window.Chart) {
  Chart.defaults.color = '#71717A';
  Chart.defaults.borderColor = 'rgba(127,127,127,0.16)';
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.font.size = 11;
}

// ==================== ESTADOS VACÍOS (genéricos, sobre contenedor) ====================
// Reciben el contenedor del gráfico (el .chart-card o el div que envuelve el SVG)
// y muestran/ocultan un mensaje de "sin datos".
function mostrarChartVacio(container, mensaje = 'No hay datos para este periodo') {
  if (!container) return;
  let emptyEl = container.querySelector('.chart-empty');
  if (!emptyEl) {
    emptyEl = document.createElement('p');
    emptyEl.className = 'chart-empty empty-msg';
    container.appendChild(emptyEl);
  }
  // Ocultar el SVG wrap si existe para que no se solape con el mensaje.
  const wrap = container.querySelector('.svg-wrap');
  if (wrap) wrap.style.display = 'none';
  emptyEl.textContent = mensaje;
  emptyEl.style.display = '';
}

function ocultarChartVacio(container) {
  if (!container) return;
  const emptyEl = container.querySelector('.chart-empty');
  if (emptyEl) emptyEl.style.display = 'none';
  const wrap = container.querySelector('.svg-wrap');
  if (wrap) wrap.style.display = '';
}

// ==================== RENDER PRINCIPAL ====================
// Nueva firma: recibe un objeto con gastos, ingresos y balance del periodo actual.
// Renderiza los 5 gráficos del dashboard usando builders SVG.
function renderizarGraficos({ gastos, ingresos, balance }) {
  renderizarEvolucionBalance();
  renderizarGaugeAhorro(balance, ingresos);
  renderizarRadarCategorias(gastos);
  renderizarBarcodeTarjetaEfectivo(gastos);
  renderizarDonutFijoVariable(gastos);
}

// ==================== 1. EVOLUCIÓN DEL BALANCE (area trend, 12 meses) ====================
function renderizarEvolucionBalance() {
  const container = document.getElementById('chart-evolucion-balance');
  if (!container) return;

  if (!window.DatosGraficos || !window.PChart) {
    mostrarChartVacio(container, 'Cargando histórico…');
    return;
  }

  const serie = window.DatosGraficos.obtenerSerieMensual(12);
  if (!serie || serie.length < 2) {
    mostrarChartVacio(container, 'Cargando histórico…');
    return;
  }

  ocultarChartVacio(container);

  const labels = serie.map(s => s.label);
  const series = [
    { name: 'Ingresos', color: CHART_PALETTE.green, data: serie.map(s => s.ingresos), w: 2 },
    { name: 'Gastos',   color: CHART_PALETTE.red,   data: serie.map(s => s.gastos),   w: 2 },
    { name: 'Balance',  color: CHART_PALETTE.blue,  data: serie.map(s => s.balance),  fill: true, w: 2.6 },
  ];
  // highlightIdx siempre explícito: último punto.
  const svg = window.PChart.areaTrend(labels, series, {
    h: 220,
    highlight: true,
    highlightIdx: serie.length - 1,
  });
  container.innerHTML = svg;

  // Leyenda
  const legend = container.parentElement.querySelector('.cc-legend');
  if (legend) {
    legend.innerHTML = [
      { label: 'Ingresos', color: CHART_PALETTE.green },
      { label: 'Gastos',   color: CHART_PALETTE.red   },
      { label: 'Balance',  color: CHART_PALETTE.blue  },
    ].map(i => `<span><i style="background:${i.color}"></i>${i.label}</span>`).join('');
  }
}

// ==================== 2. GAUGE DE AHORRO (radial arc) ====================
function renderizarGaugeAhorro(balance, ingresos) {
  const container = document.getElementById('chart-gauge-ahorro');
  if (!container) return;
  if (!window.PChart) { mostrarChartVacio(container); return; }

  const ing = Number(ingresos) || 0;
  const bal = Number(balance) || 0;
  // Tasa de ahorro = balance / ingresos * 100, clamp [0, 100].
  // Si ingresos es 0, no hay tasa definida.
  let tasa = null;
  if (ing > 0) tasa = (bal / ing) * 100;
  const clamp = Math.max(0, Math.min(tasa == null ? 0 : tasa, 100));

  // Verde si balance positivo, rojo si negativo (independiente del clamp).
  const color = bal >= 0 ? CHART_PALETTE.green : CHART_PALETTE.red;
  // Label con 1 decimal para tasas bajas (< 10%) — evita que 0.3% se muestre como "0%".
  const label = tasa == null ? '—' : (tasa < 10 ? tasa.toFixed(1) + '%' : Math.round(tasa) + '%');

  ocultarChartVacio(container);
  const svg = window.PChart.gaugeArc(clamp, 100, {
    color,
    label,
    sub: 'tasa de ahorro',
  });
  container.innerHTML = `<div class="ch-compact gauge">${svg}</div>`;
}

// ==================== 3. RADAR DE CATEGORÍAS (top 6) ====================
function renderizarRadarCategorias(gastos) {
  const container = document.getElementById('chart-radar-categorias');
  if (!container) return;
  if (!window.DatosGraficos || !window.PChart) { mostrarChartVacio(container); return; }

  const periodo = periodoActual;
  if (!periodo) { mostrarChartVacio(container); return; }

  const cats = window.DatosGraficos.obtenerGastosPorCategoria(periodo, { top: 6 });
  if (!cats || !cats.length) { mostrarChartVacio(container); return; }

  ocultarChartVacio(container);
  const axes = cats.map(c => ({ label: c.label, value: c.value }));
  const max = Math.max(...axes.map(a => a.value)) * 1.1 || 1;
  const svg = window.PChart.radar(axes, max, CHART_PALETTE.blue);
  container.innerHTML = svg;
}

// ==================== 4. BARCODE TARJETA VS EFECTIVO ====================
function renderizarBarcodeTarjetaEfectivo(gastos) {
  const container = document.getElementById('chart-barcode-tarjeta');
  if (!container) return;
  if (!window.DatosGraficos || !window.PChart) { mostrarChartVacio(container); return; }

  const periodo = periodoActual;
  if (!periodo) { mostrarChartVacio(container); return; }

  const segs = window.DatosGraficos.obtenerTarjetaVsEfectivo(periodo);
  if (!segs || !segs.length || segs.every(s => s.value === 0)) {
    mostrarChartVacio(container);
    return;
  }

  ocultarChartVacio(container);
  const svg = window.PChart.barcode(segs);
  container.innerHTML = `<div style="padding:22px 0 8px">${svg}</div>`;

  // Leyenda
  const legend = container.parentElement.querySelector('.cc-legend');
  if (legend) {
    legend.innerHTML = segs.map(s => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join('');
  }
}

// ==================== 5. DONUT FIJO VS VARIABLE ====================
function renderizarDonutFijoVariable(gastos) {
  const container = document.getElementById('chart-donut-fijo-variable');
  if (!container) return;
  if (!window.DatosGraficos || !window.PChart) { mostrarChartVacio(container); return; }

  const periodo = periodoActual;
  if (!periodo) { mostrarChartVacio(container); return; }

  const segs = window.DatosGraficos.obtenerFijoVsVariable(periodo);
  if (!segs || !segs.length || segs.every(s => s.value === 0)) {
    mostrarChartVacio(container);
    return;
  }

  ocultarChartVacio(container);
  const total = segs.reduce((s, x) => s + x.value, 0) || 1;
  const fijosPct = Math.round((segs[0].value / total) * 100);
  const svg = window.PChart.donut(segs, { value: fijosPct + '%', label: 'fijos' }, { ir: 50 });
  container.innerHTML = `<div class="ch-compact donut">${svg}</div>`;

  // Leyenda
  const legend = container.parentElement.querySelector('.cc-legend');
  if (legend) {
    legend.innerHTML = segs.map(s => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join('');
  }
}