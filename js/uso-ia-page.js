// ==================== USO DE IA — panel interno de consumo de tokens ====================
// Rediseño con builders SVG (window.PChart) y capa de datos pura (window.DatosIA).
// Lee la tabla `ia_uso_tokens` (registrada por el Edge Function ai-assistant en cada
// interacción) y muestra el consumo del usuario: totales, desglose por modelo/mes y un
// proxy de las ventanas de Ollama (últimas 5 h / últimos 7 días). El cupo real de Ollama
// Pro NO es de tokens (es por uso de GPU) ni se expone por API, por eso esos números son
// medición propia y se enlaza al dashboard de Ollama para el cupo real.

const MESES_USO = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const MES_CORTO = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

function fmtNum(n) { return Number(n || 0).toLocaleString('es-CO'); }
function _setText(id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; }
function _escHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
function _toastSafe(msg) { if (typeof mostrarToast === 'function') mostrarToast(msg, 'error'); }

async function cargarUsoIA() {
  try {
    await DatosIA.cargarUsoTokens({ force: true });
  } catch (err) {
    console.error('No se pudo cargar el uso de IA:', err);
    _toastSafe('No se pudo cargar el uso de IA');
  }

  renderResumen();
  renderVentanas();
  renderGraficos();
  renderPorModelo();
  renderPorMes();
  const vacio = document.getElementById('uso-vacio');
  const resumen = DatosIA.obtenerResumenUso();
  if (vacio) vacio.style.display = resumen.interacciones ? 'none' : 'block';
}

function renderResumen() {
  const r = DatosIA.obtenerResumenUso();
  _setText('uso-interacciones', fmtNum(r.interacciones));
  _setText('uso-tokens-total', fmtNum(r.tokensTotal));
  _setText('uso-tokens-in', fmtNum(r.tokensInput));
  _setText('uso-tokens-out', fmtNum(r.tokensOutput));
}

// Proxy de las ventanas de reseteo de Ollama (sesión 5 h / semanal 7 d). Medición nuestra.
// Techos de referencia: 100k (sesión 5h) y 500k (semanal 7d) como guías visuales.
function renderVentanas() {
  const v = DatosIA.obtenerVentanasCupo();
  renderGaugeVentana('gauge-5h', 'gauge-5h-foot', v.sesion5h.tokens, 100000, v.sesion5h.interacciones, '5 h');
  renderGaugeVentana('gauge-7d', 'gauge-7d-foot', v.semanal7d.tokens, 500000, v.semanal7d.interacciones, '7 d');
}

function renderGaugeVentana(gaugeId, footId, tokens, techo, interacciones, etiqueta) {
  const cont = document.getElementById(gaugeId);
  if (!cont || !window.PChart) return;
  // Color por umbral: verde <50%, naranja 50-80%, rojo >80% del techo de referencia.
  const frac = techo > 0 ? tokens / techo : 0;
  const color = frac > 0.8 ? '#F43F5E' : frac > 0.5 ? '#F59E0B' : '#10B981';
  cont.innerHTML = PChart.gaugeArc(tokens, techo, {
    label: fmtNum(tokens),
    sub: `${fmtNum(interacciones)} interacciones · ${etiqueta}`,
    color,
  });
  const foot = document.getElementById(footId);
  if (foot) {
    foot.innerHTML = `<span><i style="background:${color}"></i>${fmtNum(tokens)} tokens</span>
      <span class="muted" style="color:var(--text-muted)">Techo de referencia: ${fmtNum(techo)}</span>`;
  }
}

// ==================== GRÁFICOS (SVG builders) ====================
function renderGraficos() {
  if (!window.PChart) return;
  renderGraficoTokensMes();
  renderGraficoModeloDonut('chart-tokens-modelo', 'legend-tokens-modelo', 'tokens');
  renderGraficoModeloDonut('chart-inter-modelo', 'legend-inter-modelo', 'inter');
}

// Barras apiladas: tokens de entrada vs salida por mes (cronológico, últimos 6 meses).
function renderGraficoTokensMes() {
  const cont = document.getElementById('chart-tokens-mes');
  if (!cont || !window.PChart) return;
  const data = DatosIA.obtenerTokensPorMes(6);
  if (!data.labels.length) { cont.innerHTML = '<p class="empty-msg">Sin datos todavía.</p>'; return; }
  const series = [
    { name: 'Entrada', color: '#3B82F6', data: data.entrada },
    { name: 'Salida', color: '#A78BFA', data: data.salida },
  ];
  cont.innerHTML = PChart.stackedPills(data.labels, series);
  const legend = document.getElementById('legend-tokens-mes');
  if (legend) {
    legend.innerHTML = series.map(s => `<span><i style="background:${s.color}"></i>${escaparHTML(s.name)}</span>`).join('');
  }
}

// Dona por modelo. metric = 'tokens' (suma de tokens_total) | 'inter' (nº de interacciones).
function renderGraficoModeloDonut(containerId, legendId, metric) {
  const cont = document.getElementById(containerId);
  if (!cont || !window.PChart) return;
  const segs = metric === 'tokens'
    ? DatosIA.obtenerTokensPorModelo()
    : DatosIA.obtenerInteraccionesPorModelo();
  if (!segs.length) { cont.innerHTML = '<p class="empty-msg">Sin datos.</p>'; return; }
  const total = segs.reduce((s, x) => s + x.value, 0);
  const center = {
    value: metric === 'tokens' ? fmtNum(total) : fmtNum(total),
    label: metric === 'tokens' ? 'tokens' : 'interacciones',
  };
  cont.innerHTML = PChart.donut(segs, center);
  const legend = document.getElementById(legendId);
  if (legend) {
    legend.innerHTML = segs.map(s => `<span><i style="background:${s.color}"></i>${_escHtml(s.label)}</span>`).join('');
  }
}

function renderPorModelo() {
  const rows = DatosIA.obtenerTablaPorModelo();
  const tbody = document.getElementById('uso-modelo-body');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">Sin registros todavía.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${_escHtml(r.modelo)}</td>
      <td class="num">${fmtNum(r.interacciones)}</td>
      <td class="num">${fmtNum(r.tokensIn)}</td>
      <td class="num">${fmtNum(r.tokensOut)}</td>
      <td class="num"><strong>${fmtNum(r.total)}</strong></td>
    </tr>`).join('');
}

function renderPorMes() {
  const rows = DatosIA.obtenerTablaPorMes();
  const tbody = document.getElementById('uso-mes-body');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">Sin registros todavía.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${_escHtml(r.mes)}</td>
      <td class="num">${fmtNum(r.interacciones)}</td>
      <td class="num">${fmtNum(r.tokensIn)}</td>
      <td class="num">${fmtNum(r.tokensOut)}</td>
      <td class="num"><strong>${fmtNum(r.total)}</strong></td>
    </tr>`).join('');
}