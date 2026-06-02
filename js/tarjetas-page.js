// ==================== PAGINA: TARJETAS ====================

let gastosTarjetaCache = [];

async function cargarPaginaTarjetas() {
  if (!periodoActual) return;
  // Load gastos first so the tarjeta cards can show "gastado este mes" totals.
  await cargarGastosTarjetaPage();
  renderizarListaTarjetasConfig();
}

// ---- Gestión de tarjetas (CRUD) ----

function renderizarListaTarjetasConfig() {
  const container = document.getElementById('tarjetas-config-list');
  if (!tarjetasCache.length) {
    container.innerHTML = '<p class="empty-msg">No hay tarjetas registradas</p>';
    return;
  }

  // Build per-card monthly totals from gastosTarjetaCache (same period as dashboard tarjetas tab).
  const totales = {};
  const conteos = {};
  (gastosTarjetaCache || []).forEach(g => {
    if (!g.gastos_con_tarjeta) return;
    totales[g.gastos_con_tarjeta] = (totales[g.gastos_con_tarjeta] || 0) + Number(g.monto || 0);
    conteos[g.gastos_con_tarjeta] = (conteos[g.gastos_con_tarjeta] || 0) + 1;
  });

  const html = `
    <div class="tarjetas-grid">
      ${tarjetasCache.map(t => {
        const totalMes = totales[t.nombre] || 0;
        const cantidad = conteos[t.nombre] || 0;
        return `
          <article class="tarjeta-card">
            <div class="tarjeta-card-head">
              <div>
                <div class="tarjeta-card-name">${escaparHTML(t.nombre)}</div>
                <div class="tarjeta-card-meta">${cantidad === 0 ? 'Sin gastos este mes' : `${cantidad} ${cantidad === 1 ? 'gasto' : 'gastos'} este mes`}</div>
              </div>
              <span class="chip">Corte ${t.dia_corte}</span>
            </div>
            <div class="tarjeta-card-body">
              <div class="tarjeta-card-row">
                <span>Gastado este mes</span>
                <span class="num">${formatearMoneda(totalMes)}</span>
              </div>
            </div>
            <div class="tarjeta-card-actions">
              <button class="btn btn-secondary btn-sm btn-editar-tarjeta" data-id="${t.id}">Editar</button>
              <button class="btn btn-ghost btn-sm btn-eliminar-tarjeta" data-id="${t.id}">Eliminar</button>
            </div>
          </article>
        `;
      }).join('')}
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
      .update({ nombre, dia_corte: diaCorte })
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
    .update({ activa: false })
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
  // Renderizar via aplicarFiltrosTarjetas() para preservar el filtro activo
  // tras recargas por toggle pagado / editar / eliminar.
  aplicarFiltrosTarjetas();
}

function poblarFiltrosTarjetas(gastos) {
  // Preservar la selección de los filtros que rebuildean opciones desde data.
  const selectCat = document.getElementById('filtro-tarjeta-categoria');
  const prevCat = selectCat.value;
  const cats = [...new Set(gastos.map(g => g.tipo_de_gasto).filter(Boolean))].sort();
  selectCat.innerHTML = '<option value="">Todas las categorias</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
  selectCat.value = cats.includes(prevCat) ? prevCat : '';

  const selectNombre = document.getElementById('filtro-tarjeta-nombre');
  const prevNombre = selectNombre.value;
  const nombres = [...new Set(gastos.map(g => g.gastos_con_tarjeta).filter(Boolean))].sort();
  selectNombre.innerHTML = '<option value="">Todas las tarjetas</option>' +
    nombres.map(n => `<option value="${n}">${n}</option>`).join('');
  selectNombre.value = nombres.includes(prevNombre) ? prevNombre : '';
}

function aplicarFiltrosTarjetas() {
  const categoria = document.getElementById('filtro-tarjeta-categoria').value;
  const tipo = document.getElementById('filtro-tarjeta-tipo').value;
  const nombre = document.getElementById('filtro-tarjeta-nombre').value;
  const pagado = document.getElementById('filtro-tarjeta-pagado').value;
  const texto = (document.getElementById('buscar-tarjeta')?.value || '').trim().toLowerCase();

  let filtrados = gastosTarjetaCache;
  if (categoria) filtrados = filtrados.filter(g => g.tipo_de_gasto === categoria);
  if (tipo) filtrados = filtrados.filter(g => g.gasto_fijo_variable === tipo);
  if (nombre) filtrados = filtrados.filter(g => g.gastos_con_tarjeta === nombre);
  if (pagado === 'pagado') filtrados = filtrados.filter(g => g.recaudado_pagado === true);
  if (pagado === 'no_pagado') filtrados = filtrados.filter(g => g.recaudado_pagado !== true);
  if (texto) filtrados = filtrados.filter(g => (g.nombre || '').toLowerCase().includes(texto));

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
