// ==================== PAGINA: TARJETAS ====================

let gastosTarjetaCache = [];

async function cargarPaginaTarjetas() {
  if (!periodoActual) return;

  const { anio, mes } = periodoActual;
  document.getElementById('tarjetas-periodo-titulo').textContent =
    `Tarjetas — ${nombreMes(mes)} ${anio}`;

  renderizarListaTarjetasConfig();
  await cargarGastosTarjetaPage();
}

// ---- Gestión de tarjetas (CRUD) ----

function renderizarListaTarjetasConfig() {
  const container = document.getElementById('tarjetas-config-list');
  if (!tarjetasCache.length) {
    container.innerHTML = '<p class="empty-msg">No hay tarjetas registradas</p>';
    return;
  }

  const html = `
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Dia de Corte</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${tarjetasCache.map(t => `
            <tr>
              <td>${escaparHTML(t.nombre)}</td>
              <td>Dia ${t.dia_corte}</td>
              <td class="acciones">
                <button class="btn-icon btn-editar-tarjeta" data-id="${t.id}" title="Editar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button class="btn-icon btn-eliminar btn-eliminar-tarjeta" data-id="${t.id}" title="Eliminar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;

  container.innerHTML = html;

  container.querySelectorAll('.btn-editar-tarjeta').forEach(btn => {
    btn.addEventListener('click', () => abrirModalTarjeta(btn.dataset.id));
  });

  container.querySelectorAll('.btn-eliminar-tarjeta').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (confirm('Eliminar esta tarjeta? Los gastos asociados no se eliminaran.')) {
        await eliminarTarjeta(btn.dataset.id);
        await cargarTarjetas();
        actualizarCorteInfo();
        renderizarListaTarjetasConfig();
      }
    });
  });
}

async function abrirModalTarjeta(id = null) {
  const modal = document.getElementById('modal-tarjeta');
  const form = document.getElementById('form-tarjeta');
  const titulo = document.getElementById('modal-tarjeta-titulo');

  if (id) {
    titulo.textContent = 'Editar Tarjeta';
    const tarjeta = tarjetasCache.find(t => t.id === id);
    if (tarjeta) {
      form.elements['tarjeta-id'].value = tarjeta.id;
      form.elements['tarjeta-nombre'].value = tarjeta.nombre;
      form.elements['tarjeta-dia-corte'].value = tarjeta.dia_corte;
    }
  } else {
    titulo.textContent = 'Nueva Tarjeta';
    form.reset();
    form.elements['tarjeta-id'].value = '';
    form.elements['tarjeta-dia-corte'].value = '15';
  }

  modal.classList.add('active');
}

function cerrarModalTarjeta() {
  document.getElementById('modal-tarjeta').classList.remove('active');
}

async function guardarTarjeta(e) {
  e.preventDefault();
  const form = e.target;
  const id = form.elements['tarjeta-id'].value;
  const nombre = form.elements['tarjeta-nombre'].value.trim();
  const diaCorte = Number(form.elements['tarjeta-dia-corte'].value);

  if (!nombre || !diaCorte) {
    mostrarToast('Completa los campos obligatorios', 'error');
    return;
  }

  if (id) {
    const { error } = await db
      .from('tarjetas')
      .update({ nombre, dia_corte: diaCorte, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      console.error('Error actualizando tarjeta:', error);
      mostrarToast('Error al actualizar tarjeta', 'error');
      return;
    }
    mostrarToast('Tarjeta actualizada');
  } else {
    const { error } = await db
      .from('tarjetas')
      .insert({ user_id: CONFIG.USER_ID, nombre, dia_corte: diaCorte, activa: true });
    if (error) {
      console.error('Error creando tarjeta:', error);
      mostrarToast('Error al crear tarjeta', 'error');
      return;
    }
    mostrarToast('Tarjeta creada');
  }

  cerrarModalTarjeta();
  await cargarTarjetas();
  actualizarCorteInfo();
  renderizarListaTarjetasConfig();
}

async function eliminarTarjeta(id) {
  const { error } = await db
    .from('tarjetas')
    .update({ activa: false, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) {
    console.error('Error eliminando tarjeta:', error);
    mostrarToast('Error al eliminar tarjeta', 'error');
    return false;
  }
  mostrarToast('Tarjeta eliminada');
  return true;
}

// ---- Gastos con tarjeta del mes (vista filtrada) ----

async function cargarGastosTarjetaPage() {
  if (!periodoActual) return;

  const { anio, mes } = periodoActual;
  const gastos = await obtenerGastosMes(anio, mes);
  gastosTarjetaCache = gastos.filter(g => g.gastos_con_tarjeta);

  poblarFiltrosTarjetas(gastosTarjetaCache);
  renderizarGastosTarjetaFiltrados(gastosTarjetaCache);
}

function poblarFiltrosTarjetas(gastos) {
  const selectCat = document.getElementById('filtro-tarjeta-categoria');
  const cats = [...new Set(gastos.map(g => g.tipo_de_gasto).filter(Boolean))].sort();
  selectCat.innerHTML = '<option value="">Todas las categorias</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');

  const selectNombre = document.getElementById('filtro-tarjeta-nombre');
  const nombres = [...new Set(gastos.map(g => g.gastos_con_tarjeta).filter(Boolean))].sort();
  selectNombre.innerHTML = '<option value="">Todas las tarjetas</option>' +
    nombres.map(n => `<option value="${n}">${n}</option>`).join('');
  document.getElementById('filtro-tarjeta-pagado').value = '';
}

function aplicarFiltrosTarjetas() {
  const categoria = document.getElementById('filtro-tarjeta-categoria').value;
  const tipo = document.getElementById('filtro-tarjeta-tipo').value;
  const nombre = document.getElementById('filtro-tarjeta-nombre').value;
  const pagado = document.getElementById('filtro-tarjeta-pagado').value;

  let filtrados = gastosTarjetaCache;
  if (categoria) filtrados = filtrados.filter(g => g.tipo_de_gasto === categoria);
  if (tipo) filtrados = filtrados.filter(g => g.gasto_fijo_variable === tipo);
  if (nombre) filtrados = filtrados.filter(g => g.gastos_con_tarjeta === nombre);
  if (pagado === 'pagado') filtrados = filtrados.filter(g => g.recaudado_pagado === true);
  if (pagado === 'no_pagado') filtrados = filtrados.filter(g => g.recaudado_pagado !== true);

  renderizarGastosTarjetaFiltrados(filtrados, tipo);
}

function renderizarGastosTarjetaFiltrados(gastos, filtroTipo) {
  const container = document.getElementById('tarjetas-gastos-list');
  if (!gastos.length) {
    container.innerHTML = '<p class="empty-msg">No hay gastos con tarjeta para este periodo</p>';
    return;
  }

  let html = '';

  if (filtroTipo) {
    html += crearTablaGastosTarjetaHTML(gastos);
  } else {
    const fijosList = gastos.filter(g => g.gasto_fijo_variable === 'Fijo');
    const variablesList = gastos.filter(g => g.gasto_fijo_variable === 'Variable');

    if (fijosList.length) {
      html += `<h4 class="subsection-title">Fijos</h4>`;
      html += crearTablaGastosTarjetaHTML(fijosList);
    }
    if (variablesList.length) {
      html += `<h4 class="subsection-title">Variables</h4>`;
      html += crearTablaGastosTarjetaHTML(variablesList);
    }
  }

  // Total general
  const totalMonto = gastos.reduce((sum, g) => sum + (g.monto || 0), 0);
  html += `<div class="tabla-total">
    <span class="total-label">Total:</span>
    <span class="total-valor">${formatearMoneda(totalMonto)}</span>
  </div>`;

  container.innerHTML = html;
  agregarEventosGastos(container);
}
