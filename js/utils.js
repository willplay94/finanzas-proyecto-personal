function escaparHTML(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatearMoneda(valor) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(valor || 0);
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
  '#4F46E5', '#7C3AED', '#EC4899', '#EF4444', '#F97316',
  '#EAB308', '#22C55E', '#14B8A6', '#06B6D4', '#3B82F6',
  '#8B5CF6', '#D946EF', '#F43F5E',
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
