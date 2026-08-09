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

  form.reset();

  if (id) {
    const tarjeta = tarjetasCache.find(t => t.id === id);
    if (!tarjeta) {
      mostrarToast('No se encontró la tarjeta', 'error');
      return;
    }
    titulo.textContent = 'Editar Tarjeta';
    form.elements['tarjeta-id'].value = tarjeta.id;
    form.elements['tarjeta-nombre'].value = tarjeta.nombre;
    form.elements['tarjeta-dia-corte'].value = tarjeta.dia_corte;
  } else {
    titulo.textContent = 'Nueva Tarjeta';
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

  // Duplicate check (case-insensitive, trimmed) against active tarjetas, excluding current id.
  const duplicada = tarjetasCache.find(t =>
    t.nombre && t.nombre.trim().toLowerCase() === nombre.toLowerCase() && t.id !== id
  );
  if (duplicada) {
    mostrarToast('Ya existe una tarjeta con ese nombre', 'error');
    return;
  }

  if (id) {
    // EDIT — capture old name for cascade rename
    const original = tarjetasCache.find(t => t.id === id);
    const oldName = original ? original.nombre : null;

    const { error } = await db
      .from('tarjetas')
      .update({ nombre, dia_corte: diaCorte })
      .eq('id', id);
    if (error) {
      console.error('Error actualizando tarjeta:', error);
      mostrarToast('Error al actualizar tarjeta', 'error');
      return;
    }

    // Cascade rename across related tables when the name changes.
    if (oldName && oldName !== nombre) {
      const ok = await renombrarUsosTarjeta(oldName, nombre);
      if (!ok) {
        mostrarToast('Tarjeta renombrada, pero algunos registros no se actualizaron', 'error');
      } else {
        mostrarToast(`Tarjeta "${oldName}" → "${nombre}" actualizada en todos los registros`);
      }
    } else {
      mostrarToast('Tarjeta actualizada');
    }
  } else {
    const { error } = await db
      .from('tarjetas')
      .insert({ user_id: CONFIG.USER_ID, nombre, dia_corte: diaCorte, activa: true });
    if (error) {
      console.error('Error creando tarjeta:', error);
      mostrarToast(error.code === '23505' ? 'Ya existe una tarjeta con ese nombre' : 'Error al crear tarjeta', 'error');
      return;
    }
    mostrarToast('Tarjeta creada');
  }

  cerrarModalTarjeta();
  await cargarTarjetas();
  actualizarCorteInfo();
  await cargarGastosTarjetaPage();
  renderizarListaTarjetasConfig();
}

// Cascade rename: update the related tables to use the new tarjeta name.
async function renombrarUsosTarjeta(oldName, newName) {
  const [resGastos, resConfig] = await Promise.all([
    db.from('gastos')
      .update({ gastos_con_tarjeta: newName })
      .eq('user_id', CONFIG.USER_ID)
      .eq('gastos_con_tarjeta', oldName),
    db.from('config_gastos_fijos')
      .update({ gastos_con_tarjeta: newName })
      .eq('user_id', CONFIG.USER_ID)
      .eq('gastos_con_tarjeta', oldName),
  ]);

  if (resGastos.error) {
    console.error('Error renombrando gastos_con_tarjeta en gastos:', resGastos.error);
    return false;
  }
  if (resConfig.error) {
    console.error('Error renombrando gastos_con_tarjeta en config_gastos_fijos:', resConfig.error);
    return false;
  }
  return true;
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
