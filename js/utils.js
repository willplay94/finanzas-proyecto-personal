function escaparHTML(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// Render the cell-name-with-initial-icon used in gastos/ingresos tables.
// `tone`: 'red' | 'green' | 'orange' | 'blue' | 'muted' | 'yellow'
// `chipExtra`: optional HTML to render after the name (e.g. an "Anual" tag)
function renderizarIconoFila(nombre, tone = 'muted', chipExtra = '') {
  const safe = escaparHTML(nombre || '—');
  const initial = (nombre || '—').trim().charAt(0).toUpperCase() || '·';
  return `
    <div class="cell-with-initial">
      <span class="initial-badge initial-badge-${tone}">${escaparHTML(initial)}</span>
      <span class="cell-name">${safe}</span>
      ${chipExtra}
    </div>`;
}

// Render the icon cell for a gasto row, applying yellow tone and an "Anual"
// chip when the gasto is linked to a gasto_anual_id (created by the
// "Gastos anuales" feature).
function renderizarIconoFilaGasto(gasto) {
  const esAnual = !!gasto.gasto_anual_id;
  const tone = esAnual ? 'yellow' : 'red';
  const chipExtra = esAnual ? '<span class="chip yellow">Anual</span>' : '';
  return renderizarIconoFila(gasto.nombre, tone, chipExtra);
}

function formatearMoneda(valor) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(valor || 0);
}

// Versión corta de formatearMoneda para ejes/etiquetas de gráficos donde el
// espacio es limitado. Compacta miles (k), millones (M) y miles de millones (B),
// sin romper la convención COP (sin decimales, separador de miles con punto).
// Para valores < 1.000 delega en formatearMoneda (formato completo).
function formatearMonedaCorta(valor) {
  const n = Math.round(Number(valor) || 0);
  const signo = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1e9) return signo + '$' + (abs / 1e9).toFixed(1).replace('.', ',') + 'B';
  if (abs >= 1e6) return signo + '$' + (abs / 1e6).toFixed(abs % 1e6 === 0 ? 0 : 1).replace('.', ',') + 'M';
  if (abs >= 1e3) return signo + '$' + Math.round(abs / 1e3) + 'k';
  return formatearMoneda(n);
}

function formatearFecha(fecha) {
  if (!fecha) return '—';
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(fecha + 'T00:00:00'));
}

const NOMBRES_MES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function nombreMes(mes) {
  return NOMBRES_MES[mes - 1];
}

function calcularPeriodo(fecha, esTarjeta, diaCorte = CONFIG.DIA_CORTE_DEFAULT) {
  const d = new Date(fecha + 'T00:00:00');
  let anio = d.getFullYear();
  let mes = d.getMonth() + 1;
  const dia = d.getDate();

  if (esTarjeta && dia > diaCorte) {
    mes++;
    if (mes > 12) {
      mes = 1;
      anio++;
    }
  }

  return { mes_periodo: mes, anio_periodo: anio };
}

function fechaHoy() {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const d = String(hoy.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const COLORES_CATEGORIAS = [
  '#3B82F6', '#A78BFA', '#F59E0B', '#F43F5E', '#10B981',
  '#93C5FD', '#FACC15', '#1D4ED8', '#A855F7', '#EC4899',
  '#14B8A6', '#52525B',
];

function colorCategoria(index) {
  return COLORES_CATEGORIAS[index % COLORES_CATEGORIAS.length];
}

function parsearCuotas(str) {
  if (!str || typeof str !== 'string') return null;
  const match = str.trim().match(/^(\d+)\/(\d+)$/);
  if (!match) return null;
  const actual = parseInt(match[1], 10);
  const total = parseInt(match[2], 10);
  if (actual <= 0 || total <= 0) return null;
  return { actual, total };
}

function renderizarCuotaBadge(cuotaStr) {
  if (!cuotaStr) return '—';
  const cuota = parsearCuotas(cuotaStr);
  if (!cuota) return escaparHTML(cuotaStr);
  const esUltima = cuota.actual >= cuota.total;
  const clase = esUltima ? 'cuota-completa' : 'cuota-progreso';
  return `<span class="badge-cuota ${clase}">${escaparHTML(cuotaStr)}</span>`;
}

function mostrarToast(mensaje, tipo = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = mensaje;
  toast.className = `toast toast-${tipo} show`;
  setTimeout(() => toast.classList.remove('show'), 3000);
}
