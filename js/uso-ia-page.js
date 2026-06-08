// ==================== USO DE IA — panel interno de consumo de tokens ====================
// Lee la tabla `ia_uso_tokens` (que registra el Edge Function ai-assistant en cada interacción)
// y muestra el consumo del usuario: totales, desglose por modelo y por mes, y un proxy de las
// ventanas de Ollama (últimas 5 h / últimos 7 días). El cupo real de Ollama Pro NO es de tokens
// (es por uso de GPU) ni se expone por API, por eso esos números son medición propia y se enlaza
// al dashboard de Ollama para el cupo real.

const MESES_USO = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const MES_CORTO = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

// Paleta de gráficos (consistente con js/graficos.js).
const USO_PALETTE = ['#3B82F6', '#A78BFA', '#10B981', '#F59E0B', '#F43F5E', '#1D4ED8', '#93C5FD', '#52525B'];
const COLOR_ENTRADA = '#3B82F6';
const COLOR_SALIDA = '#A78BFA';
let _chartTokensMes = null, _chartTokensModelo = null, _chartInterModelo = null;

if (window.Chart) {
  Chart.defaults.color = '#71717A';                       // gris medio: legible en claro y oscuro
  Chart.defaults.borderColor = 'rgba(127,127,127,0.16)';
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.font.size = 11;
}

function fmtNum(n) { return Number(n || 0).toLocaleString('es-CO'); }
function _setText(id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; }
function _escHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
function _toastSafe(msg) { if (typeof mostrarToast === 'function') mostrarToast(msg, 'error'); }

async function cargarUsoIA() {
  let filas = [];
  try {
    const { data, error } = await db.from('ia_uso_tokens')
      .select('created_at, modelo, tokens_input, tokens_output, tokens_total')
      .eq('user_id', CONFIG.USER_ID)
      .order('created_at', { ascending: false });
    if (error) throw error;
    filas = data || [];
  } catch (err) {
    console.error('No se pudo cargar el uso de IA:', err);
    _toastSafe('No se pudo cargar el uso de IA');
  }

  renderResumen(filas);
  renderVentanas(filas);
  renderGraficos(filas);
  renderPorModelo(filas);
  renderPorMes(filas);
  const vacio = document.getElementById('uso-vacio');
  if (vacio) vacio.style.display = filas.length ? 'none' : 'block';
}

function renderResumen(filas) {
  const tIn = filas.reduce((s, f) => s + Number(f.tokens_input || 0), 0);
  const tOut = filas.reduce((s, f) => s + Number(f.tokens_output || 0), 0);
  _setText('uso-interacciones', fmtNum(filas.length));
  _setText('uso-tokens-total', fmtNum(tIn + tOut));
  _setText('uso-tokens-in', fmtNum(tIn));
  _setText('uso-tokens-out', fmtNum(tOut));
}

// Proxy de las ventanas de reseteo de Ollama (sesión 5 h / semanal 7 d). Medición nuestra.
function renderVentanas(filas) {
  const ahora = Date.now();
  const desde5h = ahora - 5 * 3600 * 1000;
  const desde7d = ahora - 7 * 86400 * 1000;
  const recientes = (desde) => filas.filter(f => new Date(f.created_at).getTime() >= desde);
  const sumaTotal = (arr) => arr.reduce((s, f) => s + Number(f.tokens_total || 0), 0);

  const r5 = recientes(desde5h), r7 = recientes(desde7d);
  _setText('uso-5h-tokens', fmtNum(sumaTotal(r5)));
  _setText('uso-5h-count', `${fmtNum(r5.length)} interacciones`);
  _setText('uso-7d-tokens', fmtNum(sumaTotal(r7)));
  _setText('uso-7d-count', `${fmtNum(r7.length)} interacciones`);
}

function renderPorModelo(filas) {
  const map = {};
  filas.forEach(f => {
    const k = f.modelo || '—';
    const m = map[k] || (map[k] = { n: 0, in: 0, out: 0 });
    m.n++; m.in += Number(f.tokens_input || 0); m.out += Number(f.tokens_output || 0);
  });
  const rows = Object.entries(map).sort((a, b) => (b[1].in + b[1].out) - (a[1].in + a[1].out));
  const tbody = document.getElementById('uso-modelo-body');
  if (tbody) tbody.innerHTML = rows.map(([modelo, m]) => `
    <tr>
      <td>${_escHtml(modelo)}</td>
      <td class="num">${fmtNum(m.n)}</td>
      <td class="num">${fmtNum(m.in)}</td>
      <td class="num">${fmtNum(m.out)}</td>
      <td class="num"><strong>${fmtNum(m.in + m.out)}</strong></td>
    </tr>`).join('');
}

function renderPorMes(filas) {
  const map = {};
  filas.forEach(f => {
    const d = new Date(f.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `${MESES_USO[d.getMonth()]} ${d.getFullYear()}`;
    const m = map[key] || (map[key] = { label, n: 0, in: 0, out: 0 });
    m.n++; m.in += Number(f.tokens_input || 0); m.out += Number(f.tokens_output || 0);
  });
  const rows = Object.entries(map).sort((a, b) => b[0].localeCompare(a[0])); // mes más reciente primero
  const tbody = document.getElementById('uso-mes-body');
  if (tbody) tbody.innerHTML = rows.map(([, m]) => `
    <tr>
      <td>${_escHtml(m.label)}</td>
      <td class="num">${fmtNum(m.n)}</td>
      <td class="num">${fmtNum(m.in)}</td>
      <td class="num">${fmtNum(m.out)}</td>
      <td class="num"><strong>${fmtNum(m.in + m.out)}</strong></td>
    </tr>`).join('');
}

// ==================== GRÁFICOS (Chart.js) ====================
function renderGraficos(filas) {
  if (!window.Chart) return;
  renderGraficoTokensMes(filas);
  renderGraficoModelo('chart-tokens-modelo', filas, 'tokens');
  renderGraficoModelo('chart-inter-modelo', filas, 'inter');
}

// Barras agrupadas: tokens de entrada vs salida por mes (cronológico, últimos 12 meses).
function renderGraficoTokensMes(filas) {
  const ctx = document.getElementById('chart-tokens-mes');
  if (!ctx) return;
  if (_chartTokensMes) { _chartTokensMes.destroy(); _chartTokensMes = null; }

  const map = {};
  filas.forEach(f => {
    const d = new Date(f.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const m = map[key] || (map[key] = { in: 0, out: 0, mo: d.getMonth(), y: d.getFullYear() });
    m.in += Number(f.tokens_input || 0);
    m.out += Number(f.tokens_output || 0);
  });
  const keys = Object.keys(map).sort().slice(-12); // cronológico ascendente, últimos 12
  if (!keys.length) return;
  const labels = keys.map(k => `${MES_CORTO[map[k].mo]} ${String(map[k].y).slice(2)}`);

  _chartTokensMes = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Entrada', data: keys.map(k => map[k].in),  backgroundColor: COLOR_ENTRADA, borderRadius: 5, categoryPercentage: 0.7, barPercentage: 0.8 },
        { label: 'Salida',  data: keys.map(k => map[k].out), backgroundColor: COLOR_SALIDA,  borderRadius: 5, categoryPercentage: 0.7, barPercentage: 0.8 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top', labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle' } },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmtNum(c.parsed.y)} tokens` } },
      },
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: 'rgba(127,127,127,0.10)' }, ticks: { callback: (v) => fmtNum(v) } },
      },
    },
  });
}

// Dona por modelo. metric = 'tokens' (suma de tokens_total) | 'inter' (nº de interacciones).
function renderGraficoModelo(canvasId, filas, metric) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  const prev = metric === 'tokens' ? _chartTokensModelo : _chartInterModelo;
  if (prev) prev.destroy();

  const agg = {};
  filas.forEach(f => {
    const k = f.modelo || '—';
    const a = agg[k] || (agg[k] = { tokens: 0, inter: 0 });
    a.tokens += Number(f.tokens_total || 0);
    a.inter += 1;
  });
  const entries = Object.entries(agg).sort((a, b) => b[1][metric] - a[1][metric]);

  const chart = (!entries.length) ? null : new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: entries.map(e => e[0]),
      datasets: [{
        data: entries.map(e => e[1][metric]),
        backgroundColor: entries.map((_, i) => USO_PALETTE[i % USO_PALETTE.length]),
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 8, boxHeight: 8, padding: 10, usePointStyle: true, pointStyle: 'circle' } },
        tooltip: {
          callbacks: {
            label: (c) => metric === 'tokens' ? `${c.label}: ${fmtNum(c.raw)} tokens` : `${c.label}: ${fmtNum(c.raw)} interacciones`,
          },
        },
      },
    },
  });
  if (metric === 'tokens') _chartTokensModelo = chart; else _chartInterModelo = chart;
}
