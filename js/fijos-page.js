// ==================== PAGINA: CONFIGURACION DE FIJOS ====================

let gastosFijosCache = [];
let ingresosFijosCache = [];
let planesPendientesCache = [];

async function cargarPaginaFijos() {
  // Planes pendientes primero para que renderizarTablaGastosFijos los incluya.
  await cargarPlanesPendientes();
  await Promise.all([
    cargarGastosFijos(),
    cargarIngresosFijos(),
  ]);
}

// ==================== BANNER: PLANES ANUALES PENDIENTES ====================

async function cargarPlanesPendientes() {
  const [{ data: planes, error: errPlan }, { data: gastosVinc, error: errGasto }] = await Promise.all([
    db.from('gastos_anuales_plan')
      .select('id, mes_periodo, anio_periodo, monto, gasto_anual_id, gastos_anuales!inner(id, nombre, user_id)')
      .eq('gastos_anuales.user_id', CONFIG.USER_ID)
      .order('anio_periodo', { ascending: true })
      .order('mes_periodo', { ascending: true }),
    db.from('gastos')
      .select('gasto_anual_id, mes_periodo, anio_periodo')
      .eq('user_id', CONFIG.USER_ID)
      .not('gasto_anual_id', 'is', null),
  ]);

  if (errPlan || errGasto) {
    console.error('Error cargando planes pendientes:', errPlan || errGasto);
    return;
  }

  const materializados = new Set(
    (gastosVinc || []).map(g => `${g.gasto_anual_id}|${g.anio_periodo}|${g.mes_periodo}`)
  );

  const pendientes = (planes || []).filter(p =>
    !materializados.has(`${p.gasto_anual_id}|${p.anio_periodo}|${p.mes_periodo}`)
  );

  planesPendientesCache = pendientes;
  renderizarBannerPlanesPendientes(pendientes);
}

function renderizarBannerPlanesPendientes(pendientes) {
  const banner = document.getElementById('banner-planes-pendientes');
  if (!banner) return;

  if (!pendientes.length) {
    banner.style.display = 'none';
    banner.innerHTML = '';
    return;
  }

  const items = pendientes.map(p => `
    <li class="banner-pendientes-item">
      <strong>${escaparHTML(p.gastos_anuales.nombre)}</strong>
      <span class="banner-pendientes-meta">· ${nombreMes(p.mes_periodo)} ${p.anio_periodo} · ${formatearMoneda(p.monto)}</span>
    </li>
  `).join('');

  banner.innerHTML = `
    <div class="banner-pendientes-header">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      <div>
        <strong>Planes anuales pendientes</strong>
        <p class="banner-pendientes-desc">Estos pagos se agregarán automáticamente cuando crees el mes correspondiente.</p>
      </div>
    </div>
    <ul class="banner-pendientes-list">${items}</ul>
  `;
  banner.style.display = '';
}

// ==================== GASTOS FIJOS ====================

async function cargarGastosFijos() {
  const { data, error } = await db
    .from('config_gastos_fijos')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .order('nombre');

  if (error) {
    console.error('Error cargando gastos fijos:', error);
    return;
  }

  gastosFijosCache = data || [];
  poblarFiltrosFijosGastos(gastosFijosCache);
  renderizarTablaGastosFijos(gastosFijosCache);
}

function poblarFiltrosFijosGastos(gastos) {
  const selectCat = document.getElementById('filtro-fijos-gasto-categoria');
  const cats = [...new Set(gastos.map(g => g.tipo_de_gasto).filter(Boolean))].sort();
  selectCat.innerHTML = '<option value="">Todas las categorias</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
}

function aplicarFiltrosFijosGastos() {
  const categoria = document.getElementById('filtro-fijos-gasto-categoria').value;
  let filtrados = gastosFijosCache;
  if (categoria) filtrados = filtrados.filter(g => g.tipo_de_gasto === categoria);
  renderizarTablaGastosFijos(filtrados);
}

function renderizarTablaGastosFijos(gastos) {
  const container = document.getElementById('fijos-gastos-list');
  const pendientes = planesPendientesCache || [];

  if (!gastos.length && !pendientes.length) {
    container.innerHTML = '<p class="empty-msg">No hay gastos fijos configurados</p>';
    return;
  }

  const ordenados = [...gastos].sort((a, b) => (b.monto || 0) - (a.monto || 0));
  const pendientesOrdenados = [...pendientes].sort((a, b) =>
    a.anio_periodo - b.anio_periodo || a.mes_periodo - b.mes_periodo
  );

  const filasNormales = ordenados.map(g => `
    <tr>
      <td>${renderizarIconoFila(g.nombre, 'red')}</td>
      <td class="monto">${formatearMoneda(g.monto)}</td>
      <td><span class="badge">${escaparHTML(g.tipo_de_gasto) || '—'}</span></td>
      <td>${g.gastos_con_tarjeta ? `<span class="badge badge-tarjeta">${escaparHTML(g.gastos_con_tarjeta)}</span>` : 'Sin tarjeta'}</td>
      <td>${renderizarCuotaBadge(g.cuotas)}</td>
      <td><span class="badge badge-${(g.prioridad || 'media').toLowerCase()}">${escaparHTML(g.prioridad) || '—'}</span></td>
      <td class="acciones">
        <button class="btn-icon btn-editar-gasto-fijo" data-id="${g.id}" title="Editar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="btn-icon btn-eliminar btn-eliminar-gasto-fijo" data-id="${g.id}" title="Eliminar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </td>
    </tr>
  `).join('');

  const filasPendientes = pendientesOrdenados.map(p => `
    <tr class="fijo-pendiente" title="Se creará automáticamente cuando el mes exista">
      <td>
        ${escaparHTML(p.gastos_anuales.nombre)}
        <span class="badge badge-pendiente">Pendiente · ${nombreMes(p.mes_periodo)} ${p.anio_periodo}</span>
      </td>
      <td class="monto">${formatearMoneda(p.monto)}</td>
      <td><span class="badge">Gasto anual</span></td>
      <td>Sin tarjeta</td>
      <td>—</td>
      <td>—</td>
      <td class="acciones"><span class="acciones-hint">Gestionar desde Gastos anuales</span></td>
    </tr>
  `).join('');

  let html = `
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Monto</th>
            <th>Categoria</th>
            <th>Tarjeta</th>
            <th>Cuotas</th>
            <th>Prioridad</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${filasNormales}
          ${filasPendientes}
        </tbody>
      </table>
    </div>`;

  const totalMonto = gastos.reduce((sum, g) => sum + (g.monto || 0), 0);
  const totalPendiente = pendientes.reduce((sum, p) => sum + Number(p.monto || 0), 0);
  html += `<div class="tabla-total">
    <span class="total-label">Total:</span>
    <span class="total-valor">${formatearMoneda(totalMonto)}</span>
    ${totalPendiente > 0 ? `<span class="total-pendiente">+ ${formatearMoneda(totalPendiente)} pendiente</span>` : ''}
  </div>`;

  container.innerHTML = html;

  container.querySelectorAll('.btn-editar-gasto-fijo').forEach(btn => {
    btn.addEventListener('click', () => abrirModalGastoFijo(btn.dataset.id));
  });

  container.querySelectorAll('.btn-eliminar-gasto-fijo').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (confirm('Eliminar este gasto fijo?')) {
        await eliminarGastoFijo(btn.dataset.id);
        await cargarGastosFijos();
      }
    });
  });
}

// ---- CRUD Gastos Fijos ----

async function abrirModalGastoFijo(id = null) {
  const modal = document.getElementById('modal-gasto-fijo');
  const form = document.getElementById('form-gasto-fijo');
  const titulo = document.getElementById('modal-gasto-fijo-titulo');

  // Poblar selects
  const selectCategoria = document.getElementById('gasto-fijo-categoria');
  selectCategoria.innerHTML = categoriasGasto.map(c =>
    `<option value="${c.nombre}">${c.nombre}</option>`
  ).join('');

  const selectTarjeta = document.getElementById('gasto-fijo-tarjeta');
  selectTarjeta.innerHTML = '<option value="">Sin tarjeta</option>' +
    tarjetasCache.map(t =>
      `<option value="${t.nombre}">${t.nombre}</option>`
    ).join('');

  if (id) {
    titulo.textContent = 'Editar Gasto Fijo';
    const { data } = await db.from('config_gastos_fijos').select('*').eq('id', id).single();
    if (data) {
      form.elements['gasto-fijo-id'].value = data.id;
      form.elements['gasto-fijo-nombre'].value = data.nombre || '';
      form.elements['gasto-fijo-monto'].value = data.monto || '';
      selectCategoria.value = data.tipo_de_gasto || '';
      selectTarjeta.value = data.gastos_con_tarjeta || '';
      form.elements['gasto-fijo-cuotas'].value = data.cuotas || '';
      form.elements['gasto-fijo-prioridad'].value = data.prioridad || 'Media';
    }
  } else {
    titulo.textContent = 'Nuevo Gasto Fijo';
    form.reset();
    form.elements['gasto-fijo-id'].value = '';
    form.elements['gasto-fijo-prioridad'].value = 'Media';
  }

  modal.classList.add('active');
}

function cerrarModalGastoFijo() {
  document.getElementById('modal-gasto-fijo').classList.remove('active');
}

async function guardarGastoFijo(e) {
  e.preventDefault();
  const form = e.target;
  const id = form.elements['gasto-fijo-id'].value;
  const datos = {
    nombre: form.elements['gasto-fijo-nombre'].value.trim(),
    monto: Number(form.elements['gasto-fijo-monto'].value),
    tipo_de_gasto: form.elements['gasto-fijo-categoria'].value,
    gastos_con_tarjeta: form.elements['gasto-fijo-tarjeta'].value || null,
    cuotas: form.elements['gasto-fijo-cuotas'].value.trim() || null,
    prioridad: form.elements['gasto-fijo-prioridad'].value,
  };

  if (!datos.nombre || !datos.monto) {
    mostrarToast('Completa los campos obligatorios', 'error');
    return;
  }

  // Validar formato de cuotas
  if (datos.cuotas && !parsearCuotas(datos.cuotas)) {
    mostrarToast('Formato de cuotas invalido. Usa numero/numero (ej: 1/6)', 'error');
    return;
  }

  if (id) {
    const { error } = await db
      .from('config_gastos_fijos')
      .update({ ...datos, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      console.error('Error actualizando gasto fijo:', error);
      mostrarToast('Error al actualizar gasto fijo', 'error');
      return;
    }
    mostrarToast('Gasto fijo actualizado');
  } else {
    const { error } = await db
      .from('config_gastos_fijos')
      .insert({ user_id: CONFIG.USER_ID, ...datos });
    if (error) {
      console.error('Error creando gasto fijo:', error);
      mostrarToast('Error al crear gasto fijo', 'error');
      return;
    }
    mostrarToast('Gasto fijo creado');
  }

  cerrarModalGastoFijo();
  await cargarGastosFijos();
}

async function eliminarGastoFijo(id) {
  const { error } = await db.from('config_gastos_fijos').delete().eq('id', id);
  if (error) {
    console.error('Error eliminando gasto fijo:', error);
    mostrarToast('Error al eliminar gasto fijo', 'error');
    return false;
  }
  mostrarToast('Gasto fijo eliminado');
  return true;
}

// ==================== INGRESOS FIJOS ====================

async function cargarIngresosFijos() {
  const { data, error } = await db
    .from('config_ingresos_fijos')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .order('nombre');

  if (error) {
    console.error('Error cargando ingresos fijos:', error);
    return;
  }

  ingresosFijosCache = data || [];
  poblarFiltrosFijosIngresos(ingresosFijosCache);
  renderizarTablaIngresosFijos(ingresosFijosCache);
}

function poblarFiltrosFijosIngresos(ingresos) {
  const selectCat = document.getElementById('filtro-fijos-ingreso-categoria');
  const cats = [...new Set(ingresos.map(i => i.tipo_de_ingreso).filter(Boolean))].sort();
  selectCat.innerHTML = '<option value="">Todas las categorias</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
}

function aplicarFiltrosFijosIngresos() {
  const categoria = document.getElementById('filtro-fijos-ingreso-categoria').value;
  let filtrados = ingresosFijosCache;
  if (categoria) filtrados = filtrados.filter(i => i.tipo_de_ingreso === categoria);
  renderizarTablaIngresosFijos(filtrados);
}

function renderizarTablaIngresosFijos(ingresos) {
  const container = document.getElementById('fijos-ingresos-list');
  if (!ingresos.length) {
    container.innerHTML = '<p class="empty-msg">No hay ingresos fijos configurados</p>';
    return;
  }

  const ordenados = [...ingresos].sort((a, b) => (b.monto || 0) - (a.monto || 0));

  let html = `
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Monto</th>
            <th>Categoria</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${ordenados.map(i => `
            <tr>
              <td>${renderizarIconoFila(i.nombre, 'green')}</td>
              <td class="monto">${formatearMoneda(i.monto)}</td>
              <td><span class="badge">${escaparHTML(i.tipo_de_ingreso) || '—'}</span></td>
              <td class="acciones">
                <button class="btn-icon btn-editar-ingreso-fijo" data-id="${i.id}" title="Editar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button class="btn-icon btn-eliminar btn-eliminar-ingreso-fijo" data-id="${i.id}" title="Eliminar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;

  // Total
  const totalMonto = ingresos.reduce((sum, i) => sum + (i.monto || 0), 0);
  html += `<div class="tabla-total">
    <span class="total-label">Total:</span>
    <span class="total-valor">${formatearMoneda(totalMonto)}</span>
  </div>`;

  container.innerHTML = html;

  container.querySelectorAll('.btn-editar-ingreso-fijo').forEach(btn => {
    btn.addEventListener('click', () => abrirModalIngresoFijo(btn.dataset.id));
  });

  container.querySelectorAll('.btn-eliminar-ingreso-fijo').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (confirm('Eliminar este ingreso fijo?')) {
        await eliminarIngresoFijo(btn.dataset.id);
        await cargarIngresosFijos();
      }
    });
  });
}

// ---- CRUD Ingresos Fijos ----

async function abrirModalIngresoFijo(id = null) {
  const modal = document.getElementById('modal-ingreso-fijo');
  const form = document.getElementById('form-ingreso-fijo');
  const titulo = document.getElementById('modal-ingreso-fijo-titulo');

  const selectCategoria = document.getElementById('ingreso-fijo-categoria');
  selectCategoria.innerHTML = categoriasIngreso.map(c =>
    `<option value="${c.nombre}">${c.nombre}</option>`
  ).join('');

  if (id) {
    titulo.textContent = 'Editar Ingreso Fijo';
    const { data } = await db.from('config_ingresos_fijos').select('*').eq('id', id).single();
    if (data) {
      form.elements['ingreso-fijo-id'].value = data.id;
      form.elements['ingreso-fijo-nombre'].value = data.nombre || '';
      form.elements['ingreso-fijo-monto'].value = data.monto || '';
      selectCategoria.value = data.tipo_de_ingreso || '';
    }
  } else {
    titulo.textContent = 'Nuevo Ingreso Fijo';
    form.reset();
    form.elements['ingreso-fijo-id'].value = '';
  }

  modal.classList.add('active');
}

function cerrarModalIngresoFijo() {
  document.getElementById('modal-ingreso-fijo').classList.remove('active');
}

async function guardarIngresoFijo(e) {
  e.preventDefault();
  const form = e.target;
  const id = form.elements['ingreso-fijo-id'].value;
  const datos = {
    nombre: form.elements['ingreso-fijo-nombre'].value.trim(),
    monto: Number(form.elements['ingreso-fijo-monto'].value),
    tipo_de_ingreso: form.elements['ingreso-fijo-categoria'].value,
  };

  if (!datos.nombre || !datos.monto) {
    mostrarToast('Completa los campos obligatorios', 'error');
    return;
  }

  if (id) {
    const { error } = await db
      .from('config_ingresos_fijos')
      .update({ ...datos, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      console.error('Error actualizando ingreso fijo:', error);
      mostrarToast('Error al actualizar ingreso fijo', 'error');
      return;
    }
    mostrarToast('Ingreso fijo actualizado');
  } else {
    const { error } = await db
      .from('config_ingresos_fijos')
      .insert({ user_id: CONFIG.USER_ID, ...datos });
    if (error) {
      console.error('Error creando ingreso fijo:', error);
      mostrarToast('Error al crear ingreso fijo', 'error');
      return;
    }
    mostrarToast('Ingreso fijo creado');
  }

  cerrarModalIngresoFijo();
  await cargarIngresosFijos();
}

async function eliminarIngresoFijo(id) {
  const { error } = await db.from('config_ingresos_fijos').delete().eq('id', id);
  if (error) {
    console.error('Error eliminando ingreso fijo:', error);
    mostrarToast('Error al eliminar ingreso fijo', 'error');
    return false;
  }
  mostrarToast('Ingreso fijo eliminado');
  return true;
}
