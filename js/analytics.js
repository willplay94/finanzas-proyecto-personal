// ==================== ANALYTICS — análisis de finanzas personales ====================
// Rediseño con builders SVG (window.PChart) y capa de datos pura (window.DatosGraficos).
// La IA (Edge Function ai-analytics) solo interpreta: recibe agregados ya calculados
// y devuelve insights/recomendaciones/resumen.

const PERIODOS_CARGA = 24;   // ventana máxima de históricos (charts de línea)
const PERIODOS_CALC = 12;    // ventana de cálculo para tops, recurrentes, promedios

let tabGastosRendered = false; // los charts en tabs ocultos se renderizan al activar el tab

// ==================== INICIALIZACIÓN ====================

async function inicializarAnalytics() {
  inicializarTabsAnalytics();
  inicializarSubtabs();

  try {
    await DatosGraficos.cargarDatosHistoricos(PERIODOS_CARGA, { force: true });
  } catch (err) {
    console.error('Error cargando datos de analytics:', err);
    mostrarToast('No se pudieron cargar los datos de analytics', 'error');
  }

  const periodos = DatosGraficos.obtenerSerieMensual(PERIODOS_CARGA);
  if (!periodos.length) {
    document.getElementById('analytics-vacio').style.display = 'block';
    document.getElementById('analytics-contenido').style.display = 'none';
    return;
  }

  renderKPIsTendencias();
  renderChartEvolucion();
  renderGaugeAhorro();
  renderRankingCategorias();
  renderRadarPerfil();
  renderComparativaCategorias();
  renderTablaHistorico();
  // Tab Gastos se renderiza perezoso al activarlo (los contenedores ocultos miden mal)
}

function inicializarTabsAnalytics() {
  document.querySelectorAll('.toolbar-tab[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.toolbar-tab[data-tab]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      document.querySelectorAll('.analytics-tab').forEach(sec => {
        sec.classList.toggle('active', sec.id === `tab-${tab}`);
      });
      if (tab === 'gastos' && !tabGastosRendered) {
        const periodos = DatosGraficos.obtenerSerieMensual(PERIODOS_CARGA);
        if (periodos.length) {
          tabGastosRendered = true;
          renderChartCategoriasMes();
          renderTopGastos();
          renderTopCategorias();
          renderRecurrentes();
          renderHormiga();
          renderInusuales();
          renderCuotasFuturas();
        }
      }
    });
  });
}

// Sub-pestañas de tablas dentro de cada tab principal. El listener tiene scope por
// sección (el tab que contiene las sub-pestañas) para no colisionar con los tabs
// principales (.toolbar-tab[data-tab]).
function inicializarSubtabs() {
  document.querySelectorAll('.subtabs').forEach(contenedor => {
    const subtabs = contenedor.querySelectorAll('.subtab[data-subtab]');
    const seccion = contenedor.parentElement; // el tab que contiene estas sub-pestañas
    subtabs.forEach(btn => {
      btn.addEventListener('click', () => {
        subtabs.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const target = btn.dataset.subtab;
        seccion.querySelectorAll('.subtab-panel').forEach(p => {
          p.classList.toggle('active', p.dataset.subtabPanel === target);
        });
      });
    });
  });
}

// ==================== HELPERS ====================

function setTexto(id, txt) {
  const el = document.getElementById(id);
  if (el) el.textContent = txt;
}

function setHTML(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

function pctTexto(pct) {
  const signo = pct > 0 ? '+' : '';
  return `${signo}${pct.toFixed(0)}%`;
}

// Construye el HTML de un delta (.delta.up=verde/.down=rojo/.flat) con flecha y porcentaje.
// En tablas de gastos: subir (pct > 0) = malo = rojo (down); bajar = bueno = verde (up).
function deltaHtml(pct, esNuevo) {
  if (esNuevo) return '<span class="delta down">▲ nuevo</span>';
  if (pct == null || pct === 0) return '<span class="delta flat">=</span>';
  const cls = pct > 0 ? 'down' : 'up';
  const arrow = pct > 0 ? '▲' : '▼';
  return `<span class="delta ${cls}">${arrow} ${pctTexto(Math.abs(pct))}</span>`;
}

// ==================== KPIs TENDENCIAS ====================

function renderKPIsTendencias() {
  const k = DatosGraficos.obtenerKPIsAnalytics();

  // 1. Balance proyectado
  const p = k.proyeccion;
  setTexto('kpi-proyeccion-val', formatearMoneda(p.valor));
  const cardProy = document.getElementById('kpi-proyeccion');
  if (cardProy) cardProy.classList.toggle('positivo', p.valor >= 0);
  setHTML('kpi-proyeccion-delta', p.suficienteHistoria
    ? `<span class="muted">Fijos ${formatearMoneda(p.ingresosFijos - p.gastosFijos)} − var. prom. ${formatearMoneda(p.promVariables)}</span>`
    : `<span class="muted">Estimación con poca historia (menos de 3 meses)</span>`);

  // 2. Tasa de ahorro promedio
  const serie = DatosGraficos.obtenerSerieMensual(PERIODOS_CALC);
  const conTasa = serie.filter(s => s.tasaAhorro !== null);
  setTexto('kpi-ahorro-val', k.tasaAhorroProm === null ? '—' : `${k.tasaAhorroProm.toFixed(1)}%`);
  let tendenciaTxt = 'Balance ÷ ingresos, promedio 12m';
  if (conTasa.length >= 6) {
    const ult3t = conTasa.slice(-3).reduce((s, x) => s + x.tasaAhorro, 0) / 3;
    const prev3t = conTasa.slice(-6, -3).reduce((s, x) => s + x.tasaAhorro, 0) / 3;
    tendenciaTxt = ult3t >= prev3t
      ? `▲ Mejorando: ${ult3t.toFixed(1)}% último trimestre`
      : `▼ Bajando: ${ult3t.toFixed(1)}% último trimestre`;
  }
  setHTML('kpi-ahorro-delta', `<span class="muted">${escaparHTML(tendenciaTxt)}</span>`);

  // 3. Gasto promedio mensual
  const conMovimiento = serie.filter(s => s.gastos > 0);
  setTexto('kpi-prom-gasto-val', formatearMoneda(k.gastoPromMensual));
  let gastoSub = 'Promedio de los últimos 12 meses';
  if (conMovimiento.length >= 2) {
    const caro = conMovimiento.reduce((a, b) => (b.gastos > a.gastos ? b : a));
    const barato = conMovimiento.reduce((a, b) => (b.gastos < a.gastos ? b : a));
    gastoSub = `Más caro: ${caro.label} · Más barato: ${barato.label}`;
  }
  setHTML('kpi-prom-gasto-delta', `<span class="muted">${escaparHTML(gastoSub)}</span>`);

  // 4. Categoría líder
  setTexto('kpi-categoria-val', k.categoriaLider ? k.categoriaLider.label : '—');
  setHTML('kpi-categoria-delta', k.categoriaLider
    ? `<span class="muted">${formatearMoneda(k.categoriaLider.value)} en 12 meses</span>`
    : `<span class="muted">Sin gastos registrados</span>`);
}

// ==================== CHARTS TENDENCIAS ====================

function renderChartEvolucion() {
  const cont = document.getElementById('chart-evolucion');
  if (!cont || !window.PChart) return;
  const serie = DatosGraficos.obtenerSerieMensual(PERIODOS_CARGA);
  if (!serie.length) { cont.innerHTML = ''; return; }

  const labels = serie.map(s => s.label);
  const series = [
    { name: 'Ingresos', color: '#10B981', data: serie.map(s => s.ingresos) },
    { name: 'Gastos', color: '#F43F5E', data: serie.map(s => s.gastos) },
    { name: 'Balance', color: '#3B82F6', data: serie.map(s => s.balance), fill: true },
  ];
  cont.innerHTML = PChart.areaTrend(labels, series, { highlight: true, highlightIdx: serie.length - 1 });

  // Leyenda
  const legend = document.getElementById('legend-evolucion');
  if (legend) {
    legend.innerHTML = series.map(s => `<span><i style="background:${s.color}"></i>${escaparHTML(s.name)}</span>`).join('');
  }
}

function renderGaugeAhorro() {
  const cont = document.getElementById('chart-gauge-ahorro');
  if (!cont || !window.PChart) return;
  const k = DatosGraficos.obtenerKPIsAnalytics();
  const tasa = k.tasaAhorroProm;
  if (tasa == null) { cont.innerHTML = '<p class="empty-msg">Sin tasa de ahorro</p>'; return; }

  // Color por umbral: verde ≥25%, naranja ≥10%, rojo <10%.
  const color = tasa >= 25 ? '#10B981' : tasa >= 10 ? '#F59E0B' : '#F43F5E';
  const max = 100;
  cont.innerHTML = PChart.gaugeArc(tasa, max, {
    label: `${tasa.toFixed(1)}%`,
    sub: 'Promedio 12m',
    color,
  });
}

function renderRankingCategorias() {
  const cont = document.getElementById('chart-ranking');
  if (!cont || !window.PChart) return;
  const ranking = DatosGraficos.obtenerRankingCategorias(PERIODOS_CALC, 6);
  if (!ranking.length) { cont.innerHTML = '<p class="empty-msg">Sin gastos registrados</p>'; return; }
  // barsVHighlight: highlightIndex = 0 (el más alto, que es el primero del ranking)
  cont.innerHTML = PChart.barsVHighlight(
    ranking.map(r => ({ label: r.label, value: r.value, color: r.color })),
    0
  );
}

function renderRadarPerfil() {
  const cont = document.getElementById('chart-radar');
  if (!cont || !window.PChart) return;
  const ranking = DatosGraficos.obtenerRankingCategorias(PERIODOS_CALC, 6);
  if (!ranking.length) { cont.innerHTML = '<p class="empty-msg">Sin categorías para perfilar</p>'; return; }
  const max = Math.max(...ranking.map(r => r.value)) * 1.1 || 1;
  const axes = ranking.map(r => ({ label: r.label, value: r.value }));
  cont.innerHTML = PChart.radar(axes, max, '#3B82F6');
  const sub = document.getElementById('cc-sub-radar');
  if (sub) sub.textContent = `Top ${ranking.length} categorías (12m)`;
}

// ==================== TAB TENDENCIAS: tablas ====================

function renderComparativaCategorias() {
  const tbody = document.getElementById('comparativa-body');
  if (!tbody) return;
  const rows = DatosGraficos.obtenerComparativa();
  if (!rows) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-msg">Se necesitan al menos 2 meses para comparar.</td></tr>`;
    return;
  }
  const actual = DatosGraficos.obtenerSerieMensual(1)[0];
  const serie = DatosGraficos.obtenerSerieMensual(2);
  const anterior = serie.length >= 2 ? serie[0] : null;
  const titulo = document.getElementById('comparativa-titulo');
  if (titulo && actual && anterior) {
    titulo.textContent = `Comparativa por categoría: ${actual.label} vs ${anterior.label}`;
  }
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-msg">Sin gastos en estos meses.</td></tr>`;
    return;
  }
  const max = Math.max(...rows.map(r => Math.max(r.cur, r.prev))) || 1;
  tbody.innerHTML = rows.map(r => {
    const curW = (r.cur / max) * 100;
    const prevW = (r.prev / max) * 100;
    return `<tr>
      <td class="tname"><span class="dot" style="background:${r.color}"></span>${escaparHTML(r.cat)}</td>
      <td class="tbar-cell">
        <div class="tbar-wrap">
          <div class="tbar" style="width:${curW.toFixed(1)}%;background:${r.color}"></div>
          <span class="mono">${formatearMoneda(r.cur)}</span>
        </div>
      </td>
      <td class="tbar-cell">
        <div class="tbar-wrap">
          <div class="tbar" style="width:${prevW.toFixed(1)}%;background:var(--text-muted)"></div>
          <span class="mono">${formatearMoneda(r.prev)}</span>
        </div>
      </td>
      <td>${deltaHtml(r.deltaPct, r.esNuevo)}</td>
    </tr>`;
  }).join('');
}

function renderTablaHistorico() {
  const tbody = document.getElementById('historico-body');
  if (!tbody) return;
  const serie = DatosGraficos.obtenerHistorico(PERIODOS_CALC);
  if (!serie.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-msg">Sin historia todavía.</td></tr>`;
    return;
  }
  const maxGasto = Math.max(...serie.map(s => s.gastos)) || 1;
  tbody.innerHTML = serie.map(s => {
    const w = (s.gastos / maxGasto) * 100;
    return `<tr>
      <td class="tname">${escaparHTML(s.label)}</td>
      <td class="mono">${formatearMoneda(s.ingresos)}</td>
      <td class="tbar-cell">
        <div class="tbar-wrap">
          <div class="tbar" style="width:${w.toFixed(1)}%;background:#F43F5E"></div>
          <span class="mono">${formatearMoneda(s.gastos)}</span>
        </div>
      </td>
      <td class="mono ${s.balance >= 0 ? 'pos' : 'neg'}">${formatearMoneda(s.balance)}</td>
      <td>${s.tasaAhorro === null ? '—' : `${s.tasaAhorro.toFixed(1)}%`}</td>
    </tr>`;
  }).join('');
}

// ==================== TAB GASTOS ====================

function renderChartCategoriasMes() {
  const cont = document.getElementById('chart-categorias-mes');
  if (!cont || !window.PChart) return;
  const { labels, datasets } = DatosGraficos.obtenerBarrasApiladasCategorias(6, 6);
  if (!labels.length) { cont.innerHTML = '<p class="empty-msg">Sin gastos en la ventana.</p>'; return; }
  cont.innerHTML = PChart.stackedPills(labels, datasets, { radius: 0, seg: 0 });
  const legend = document.getElementById('legend-categorias-mes');
  if (legend) {
    legend.innerHTML = datasets.map(d => `<span><i style="background:${d.color}"></i>${escaparHTML(d.label)}</span>`).join('');
  }
}

function renderTopGastos() {
  const tbody = document.getElementById('top-gastos-body');
  if (!tbody) return;
  const rows = DatosGraficos.obtenerTopGastos(PERIODOS_CALC, 10);
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-msg">Sin gastos en la ventana.</td></tr>`;
    return;
  }
  const max = Math.max(...rows.map(r => r.monto)) || 1;
  tbody.innerHTML = rows.map((g, i) => {
    const w = (g.monto / max) * 100;
    return `<tr>
      <td>${i + 1}</td>
      <td class="tname">${escaparHTML(g.nombre || '—')}${g.cuotas ? ` <span class="chip-mini">${escaparHTML(g.cuotas)}</span>` : ''}</td>
      <td>${escaparHTML(g.categoria)}</td>
      <td>${escaparHTML(g.label)}</td>
      <td class="tbar-cell">
        <div class="tbar-wrap">
          <div class="tbar" style="width:${w.toFixed(1)}%;background:#F43F5E"></div>
          <span class="mono">${formatearMoneda(g.monto)}</span>
        </div>
      </td>
    </tr>`;
  }).join('');
}

function renderTopCategorias() {
  const tbody = document.getElementById('top-categorias-body');
  if (!tbody) return;
  const ranking = DatosGraficos.obtenerRankingCategorias(PERIODOS_CALC, 5);
  if (!ranking.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-msg">Sin gastos registrados.</td></tr>`;
    return;
  }
  const max = Math.max(...ranking.map(r => r.value)) || 1;
  tbody.innerHTML = ranking.map(r => {
    const w = (r.value / max) * 100;
    return `<tr>
      <td class="tname"><span class="dot" style="background:${r.color}"></span>${escaparHTML(r.label)}</td>
      <td class="tbar-cell">
        <div class="tbar-wrap">
          <div class="tbar" style="width:${w.toFixed(1)}%;background:${r.color}"></div>
          <span class="mono">${formatearMoneda(r.value)}</span>
        </div>
      </td>
      <td class="mono">${formatearMoneda(r.promedio)}</td>
      <td class="mono">${formatearMoneda(r.actual)}</td>
      <td>${deltaHtml(r.deltaPct, r.esNuevo)}</td>
    </tr>`;
  }).join('');
}

function renderRecurrentes() {
  const tbody = document.getElementById('recurrentes-body');
  if (!tbody) return;
  const rows = DatosGraficos.obtenerRecurrentes({ minMeses: 3, top: 15 });
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-msg">Aún no hay gastos que se repitan en 3+ meses.</td></tr>`;
    return;
  }
  const max = Math.max(...rows.map(r => r.total)) || 1;
  tbody.innerHTML = rows.map(r => {
    const w = (r.total / max) * 100;
    const tend = r.tendenciaPct;
    let tendHtml = '<span class="delta flat">estable</span>';
    if (tend !== null && Math.abs(tend) >= 3) {
      tendHtml = tend > 0
        ? `<span class="delta down">▲ ${pctTexto(Math.abs(tend))}</span>`
        : `<span class="delta up">▼ ${pctTexto(Math.abs(tend))}</span>`;
    }
    return `<tr>
      <td class="tname">${escaparHTML(r.nombre)}${r.conCuotas ? ' <span class="chip-mini">cuotas</span>' : ''}</td>
      <td>${r.meses} meses</td>
      <td class="mono">${formatearMoneda(r.promedio)}</td>
      <td>${tendHtml}</td>
      <td class="tbar-cell">
        <div class="tbar-wrap">
          <div class="tbar" style="width:${w.toFixed(1)}%;background:#A78BFA"></div>
          <span class="mono">${formatearMoneda(r.total)}</span>
        </div>
      </td>
    </tr>`;
  }).join('');
}

function renderHormiga() {
  const tbody = document.getElementById('hormiga-body');
  if (!tbody) return;
  const rows = DatosGraficos.obtenerHormiga({ top: 10 });
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-msg">Sin gastos hormiga detectados. 🐜✓</td></tr>`;
    return;
  }
  const max = Math.max(...rows.map(r => r.total)) || 1;
  tbody.innerHTML = rows.map(r => {
    const w = (r.total / max) * 100;
    return `<tr>
      <td class="tname">${escaparHTML(r.nombre)}</td>
      <td>${r.count} veces</td>
      <td class="mono">${formatearMoneda(r.promedio)}</td>
      <td class="tbar-cell">
        <div class="tbar-wrap">
          <div class="tbar" style="width:${w.toFixed(1)}%;background:#F59E0B"></div>
          <span class="mono">${formatearMoneda(r.total)}</span>
        </div>
      </td>
    </tr>`;
  }).join('');
}

function renderInusuales() {
  const tbody = document.getElementById('inusuales-body');
  if (!tbody) return;
  const serie = DatosGraficos.obtenerSerieMensual(PERIODOS_CARGA);
  if (serie.length < 3) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-msg">Se necesitan al menos 3 meses de historia para detectar gastos inusuales.</td></tr>`;
    return;
  }
  const rows = DatosGraficos.obtenerInusuales();
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-msg">Sin gastos fuera de lo normal este mes. ✓</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(u => `
    <tr>
      <td class="tname">${escaparHTML(u.nombre || '—')}${u.esNuevo ? ' <span class="chip-mini">Nuevo</span>' : ''}</td>
      <td>${escaparHTML(u.categoria)}</td>
      <td class="mono">${formatearMoneda(u.monto)}</td>
      <td class="mono">${formatearMoneda(u.medianaCategoria)}</td>
      <td><span class="delta down">▲ ${pctTexto(u.desvioPct)} sobre mediana</span></td>
    </tr>`).join('');
}

function renderCuotasFuturas() {
  const tbody = document.getElementById('cuotas-futuras-body');
  if (!tbody) return;
  const { detalle, deudaPendiente, activas } = DatosGraficos.obtenerCuotasFuturas();
  setTexto('cuotas-futuras-resumen', activas
    ? `${activas} cuotas activas · Deuda pendiente total: ${formatearMoneda(deudaPendiente)}`
    : 'No tienes cuotas activas. ✓');
  if (!activas) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-msg">Sin compromisos futuros de cuotas.</td></tr>`;
    return;
  }
  // Ordenar por pendiente total descendente
  const rows = detalle.slice().sort((a, b) => b.pendienteTotal - a.pendienteTotal);
  const max = Math.max(...rows.map(r => r.pendienteTotal)) || 1;
  tbody.innerHTML = rows.map(r => {
    const w = (r.pendienteTotal / max) * 100;
    return `<tr>
      <td class="tname">${escaparHTML(r.nombre)}</td>
      <td class="mono">${r.cuotaActual}/${r.cuotaTotal}</td>
      <td class="mono">${r.cuotaTotal}</td>
      <td class="mono">${formatearMoneda(r.montoMensual)}</td>
      <td class="mono">${r.mesesRestantes}</td>
      <td class="tbar-cell">
        <div class="tbar-wrap">
          <div class="tbar" style="width:${w.toFixed(1)}%;background:#3B82F6"></div>
          <span class="mono">${formatearMoneda(r.pendienteTotal)}</span>
        </div>
      </td>
    </tr>`;
  }).join('');
}

