// ==================== PAGINA: CONTROL DE SUSCRIPCIONES Y DEUDA ====================

const NOMBRES_CATEGORIA_SUSCRIPCION = ['suscripciones', 'suscripcion', 'suscripción', 'subscripciones'];

async function cargarControlDeuda() {
  const { data, error } = await db
    .from('config_gastos_fijos')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .order('nombre');

  if (error) {
    console.error('Error cargando config_gastos_fijos:', error);
    mostrarToast('Error al cargar datos', 'error');
    return;
  }

  const registros = data || [];
  const deudas = registros.filter(r => parsearCuotas(r.cuotas) !== null);
  const suscripciones = registros.filter(r => esSuscripcion(r.tipo_de_gasto));

  renderizarDeudas(deudas);
  renderizarSuscripciones(suscripciones);
  renderizarResumen(deudas, suscripciones);
}

function esSuscripcion(categoria) {
  if (!categoria) return false;
  return NOMBRES_CATEGORIA_SUSCRIPCION.includes(categoria.trim().toLowerCase());
}

// ---- Deudas activas ----

function renderizarDeudas(deudas) {
  const container = document.getElementById('deudas-list');
  if (!deudas.length) {
    container.innerHTML = '<p class="empty-msg">No tienes deudas activas con cuotas.</p>';
    return;
  }

  const cards = deudas.map(d => {
    const cuota = parsearCuotas(d.cuotas);
    const pagadas = Math.min(cuota.actual, cuota.total);
    const total = cuota.total;
    const monto = Number(d.monto) || 0;
    const totalDeuda = monto * total;
    const pagado = monto * pagadas;
    const pendiente = monto * (total - pagadas);
    const porcentaje = total > 0 ? Math.min((pagadas / total) * 100, 100) : 0;

    return `
      <article class="deuda-card">
        <header class="deuda-card-header">
          <div class="deuda-card-title">
            <h4>${escaparHTML(d.nombre)}</h4>
            ${d.tipo_de_gasto ? `<span class="deuda-card-cat">${escaparHTML(d.tipo_de_gasto)}</span>` : ''}
          </div>
          <div class="deuda-card-cuota">
            ${renderizarCuotaBadge(`${pagadas}/${total}`)}
            ${d.gastos_con_tarjeta ? `<span class="deuda-card-tarjeta">${escaparHTML(d.gastos_con_tarjeta)}</span>` : ''}
          </div>
        </header>
        <div class="progreso-bar">
          <div class="progreso-fill" style="width: ${porcentaje.toFixed(1)}%"></div>
        </div>
        <div class="progreso-meta">
          <span>${pagadas} de ${total} cuotas pagadas (${porcentaje.toFixed(0)}%)</span>
        </div>
        <div class="deuda-card-montos">
          <div>
            <span class="label">Cuota</span>
            <span class="valor">${formatearMoneda(monto)}</span>
          </div>
          <div>
            <span class="label">Pagado</span>
            <span class="valor ingreso">${formatearMoneda(pagado)}</span>
          </div>
          <div>
            <span class="label">Pendiente</span>
            <span class="valor gasto">${formatearMoneda(pendiente)}</span>
          </div>
          <div>
            <span class="label">Total</span>
            <span class="valor">${formatearMoneda(totalDeuda)}</span>
          </div>
        </div>
      </article>`;
  }).join('');

  container.innerHTML = `<div class="deudas-grid">${cards}</div>`;
}

// ---- Suscripciones ----

function renderizarSuscripciones(suscripciones) {
  const container = document.getElementById('suscripciones-list');
  if (!suscripciones.length) {
    container.innerHTML = '<p class="empty-msg">No tienes suscripciones registradas. Agrega un gasto fijo con la categoria "Suscripciones".</p>';
    return;
  }

  const filas = suscripciones.map(s => {
    const mensual = Number(s.monto) || 0;
    const anual = mensual * 12;
    return `
      <tr>
        <td>${renderizarIconoFila(s.nombre, 'red')}</td>
        <td>${s.gastos_con_tarjeta ? escaparHTML(s.gastos_con_tarjeta) : '—'}</td>
        <td class="monto">${formatearMoneda(mensual)}</td>
        <td class="monto">${formatearMoneda(anual)}</td>
      </tr>`;
  }).join('');

  const totalMensual = suscripciones.reduce((sum, s) => sum + (Number(s.monto) || 0), 0);
  const totalAnual = totalMensual * 12;

  container.innerHTML = `
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Suscripcion</th>
            <th>Tarjeta</th>
            <th>Mensual</th>
            <th>Anual proyectado</th>
          </tr>
        </thead>
        <tbody>${filas}</tbody>
        <tfoot>
          <tr class="data-table-total">
            <td colspan="2">Total</td>
            <td class="monto">${formatearMoneda(totalMensual)}</td>
            <td class="monto">${formatearMoneda(totalAnual)}</td>
          </tr>
        </tfoot>
      </table>
    </div>`;
}

// ---- Resumen ----

function renderizarResumen(deudas, suscripciones) {
  // Deudas
  const pendienteDeudas = deudas.reduce((sum, d) => {
    const cuota = parsearCuotas(d.cuotas);
    if (!cuota) return sum;
    const pagadas = Math.min(cuota.actual, cuota.total);
    const monto = Number(d.monto) || 0;
    return sum + monto * (cuota.total - pagadas);
  }, 0);

  document.getElementById('resumen-deudas-count').textContent = deudas.length;
  document.getElementById('resumen-deudas-pendiente').textContent = `Pendiente: ${formatearMoneda(pendienteDeudas)}`;

  // Suscripciones
  const totalMensual = suscripciones.reduce((sum, s) => sum + (Number(s.monto) || 0), 0);
  document.getElementById('resumen-susc-count').textContent = suscripciones.length;
  document.getElementById('resumen-susc-mensual').textContent = `Mensual: ${formatearMoneda(totalMensual)}`;
  document.getElementById('resumen-susc-anual').textContent = formatearMoneda(totalMensual * 12);
}
