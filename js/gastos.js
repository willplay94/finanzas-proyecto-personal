let categoriasGasto = [];
let tarjetasCache = [];
let gastosMesCache = [];

async function cargarCategoriasGasto() {
  const { data } = await db
    .from('categorias_gasto')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .eq('activa', true)
    .order('nombre');
  categoriasGasto = data || [];
  return categoriasGasto;
}

async function cargarTarjetas() {
  const { data } = await db
    .from('tarjetas')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .eq('activa', true)
    .order('nombre');
  tarjetasCache = data || [];
  return tarjetasCache;
}

async function obtenerGastosMes(anio, mes) {
  const { data, error } = await db
    .from('gastos')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .eq('anio_periodo', anio)
    .eq('mes_periodo', mes)
    .order('fecha_gasto', { ascending: false });

  if (error) {
    console.error('Error cargando gastos:', error);
    return [];
  }
  return data || [];
}

async function crearGasto(datos) {
  const esTarjeta = datos.gastos_con_tarjeta && datos.gastos_con_tarjeta !== '';
  const tarjeta = esTarjeta
    ? tarjetasCache.find(t => t.nombre === datos.gastos_con_tarjeta)
    : null;
  const diaCorte = tarjeta ? tarjeta.dia_corte : CONFIG.DIA_CORTE_DEFAULT;
  const { mes_periodo, anio_periodo } = calcularPeriodo(
    datos.fecha_gasto,
    esTarjeta,
    diaCorte
  );

  // Si es gasto con tarjeta y el periodo no existe, preguntar al usuario
  if (esTarjeta) {
    const periodoExiste = periodosCache.some(p => p.anio === anio_periodo && p.mes === mes_periodo);
    if (!periodoExiste) {
      const confirmar = confirm(
        `Este gasto con tarjeta se asigna a ${nombreMes(mes_periodo)} ${anio_periodo}, ` +
        `que aun no existe. ¿Deseas crear el nuevo mes?`
      );
      if (!confirmar) {
        mostrarToast('Gasto cancelado', 'error');
        return null;
      }
    }
  }

  await asegurarPeriodoExiste(anio_periodo, mes_periodo);

  const { data, error } = await db
    .from('gastos')
    .insert({
      user_id: CONFIG.USER_ID,
      nombre: datos.nombre,
      monto: Number(datos.monto),
      tipo_de_gasto: datos.tipo_de_gasto,
      gasto_fijo_variable: datos.gasto_fijo_variable,
      gastos_con_tarjeta: esTarjeta ? datos.gastos_con_tarjeta : null,
      cuotas: datos.cuotas || null,
      prioridad: datos.prioridad,
      recaudado_pagado: false,
      fecha_gasto: datos.fecha_gasto,
      mes_periodo,
      anio_periodo,
    })
    .select();

  if (error) {
    console.error('Error creando gasto:', error);
    mostrarToast('Error al crear gasto', 'error');
    return null;
  }

  mostrarToast('Gasto creado');
  if (window.DatosGraficos) window.DatosGraficos.invalidarCacheHistoricos();
  return data?.[0] || null;
}

async function actualizarGasto(id, datos) {
  const esTarjeta = datos.gastos_con_tarjeta && datos.gastos_con_tarjeta !== '';
  const tarjeta = esTarjeta
    ? tarjetasCache.find(t => t.nombre === datos.gastos_con_tarjeta)
    : null;
  const diaCorte = tarjeta ? tarjeta.dia_corte : CONFIG.DIA_CORTE_DEFAULT;
  const { mes_periodo, anio_periodo } = calcularPeriodo(
    datos.fecha_gasto,
    esTarjeta,
    diaCorte
  );

  await asegurarPeriodoExiste(anio_periodo, mes_periodo);

  const { error } = await db
    .from('gastos')
    .update({
      nombre: datos.nombre,
      monto: Number(datos.monto),
      tipo_de_gasto: datos.tipo_de_gasto,
      gasto_fijo_variable: datos.gasto_fijo_variable,
      gastos_con_tarjeta: esTarjeta ? datos.gastos_con_tarjeta : null,
      cuotas: datos.cuotas || null,
      prioridad: datos.prioridad,
      fecha_gasto: datos.fecha_gasto,
      mes_periodo,
      anio_periodo,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) {
    console.error('Error actualizando gasto:', error);
    mostrarToast('Error al actualizar gasto', 'error');
    return false;
  }

  mostrarToast('Gasto actualizado');
  if (window.DatosGraficos) window.DatosGraficos.invalidarCacheHistoricos();
  return true;
}

async function eliminarGasto(id) {
  const { error } = await db.from('gastos').delete().eq('id', id);
  if (error) {
    console.error('Error eliminando gasto:', error);
    mostrarToast('Error al eliminar gasto', 'error');
    return false;
  }
  mostrarToast('Gasto eliminado');
  if (window.DatosGraficos) window.DatosGraficos.invalidarCacheHistoricos();
  return true;
}

async function togglePagadoGasto(id, estado) {
  const { error } = await db
    .from('gastos')
    .update({ recaudado_pagado: estado, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) {
    console.error('Error:', error);
    return false;
  }
  if (window.DatosGraficos) window.DatosGraficos.invalidarCacheHistoricos();
  return true;
}

function renderizarTablaGastosUnificada(gastos, containerId, filtroTipo) {
  const container = document.getElementById(containerId);
  if (!gastos.length) {
    container.innerHTML = '<p class="empty-msg">No hay gastos registrados</p>';
    return;
  }

  let html = '';

  if (filtroTipo) {
    // Si hay filtro de tipo activo, no separar en subsecciones
    html += crearTablaGastosUnificadaHTML(gastos);
  } else {
    const fijosList = gastos.filter(g => g.gasto_fijo_variable === 'Fijo');
    const variablesList = gastos.filter(g => g.gasto_fijo_variable === 'Variable');

    if (fijosList.length) {
      html += `<h4 class="subsection-title">Fijos</h4>`;
      html += crearTablaGastosUnificadaHTML(fijosList);
    }
    if (variablesList.length) {
      html += `<h4 class="subsection-title">Variables</h4>`;
      html += crearTablaGastosUnificadaHTML(variablesList);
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

function poblarFiltrosGastos(gastos) {
  // Preserve the user's selection across re-renders triggered by saves/edits.
  // Only the categoria options are rebuilt from the current data; the other
  // filters keep their state because they're static <option> lists.
  const selectCat = document.getElementById('filtro-gasto-categoria');
  const prev = selectCat.value;
  const cats = [...new Set(gastos.map(g => g.tipo_de_gasto).filter(Boolean))].sort();
  selectCat.innerHTML = '<option value="">Todas las categorias</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
  selectCat.value = cats.includes(prev) ? prev : '';
}

function aplicarFiltrosGastos() {
  const categoria = document.getElementById('filtro-gasto-categoria').value;
  const tipo = document.getElementById('filtro-gasto-tipo').value;
  const pagado = document.getElementById('filtro-gasto-pagado').value;
  const prioridad = document.getElementById('filtro-gasto-prioridad')?.value || '';
  const texto = (document.getElementById('buscar-gasto')?.value || '').trim().toLowerCase();

  let filtrados = gastosMesCache;
  if (categoria) filtrados = filtrados.filter(g => g.tipo_de_gasto === categoria);
  if (tipo) filtrados = filtrados.filter(g => g.gasto_fijo_variable === tipo);
  if (pagado === 'pagado') filtrados = filtrados.filter(g => g.recaudado_pagado === true);
  if (pagado === 'no_pagado') filtrados = filtrados.filter(g => g.recaudado_pagado !== true);
  if (prioridad) filtrados = filtrados.filter(g => (g.prioridad || '') === prioridad);
  if (texto) filtrados = filtrados.filter(g => (g.nombre || '').toLowerCase().includes(texto));

  renderizarTablaGastosUnificada(filtrados, 'gastos-list', tipo);
}

function renderizarTablaGastos(gastos, containerId) {
  const container = document.getElementById(containerId);
  if (!gastos.length) {
    container.innerHTML = '<p class="empty-msg">No hay gastos registrados</p>';
    return;
  }

  const fijosList = gastos.filter(g => g.gasto_fijo_variable === 'Fijo');
  const variablesList = gastos.filter(g => g.gasto_fijo_variable === 'Variable');

  let html = '';

  if (fijosList.length) {
    html += `<h4 class="subsection-title">Fijos</h4>`;
    html += crearTablaGastosHTML(fijosList);
  }
  if (variablesList.length) {
    html += `<h4 class="subsection-title">Variables</h4>`;
    html += crearTablaGastosHTML(variablesList);
  }

  container.innerHTML = html;
  agregarEventosGastos(container);
}

function crearTablaGastosUnificadaHTML(gastos) {
  const ordenados = [...gastos].sort((a, b) => (b.monto || 0) - (a.monto || 0));
  return `
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Monto</th>
            <th>Categoria</th>
            <th>Tipo</th>
            <th>Tarjeta</th>
            <th>Cuotas</th>
            <th>Prioridad</th>
            <th>Fecha</th>
            <th>Pagado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${ordenados.map(g => `
            <tr class="${g.recaudado_pagado ? 'row-pagado' : ''}" data-id="${g.id}" data-tipo="gasto">
              <td>${renderizarIconoFilaGasto(g)}</td>
              <td class="monto">${formatearMoneda(g.monto)}</td>
              <td><span class="badge">${escaparHTML(g.tipo_de_gasto) || '—'}</span></td>
              <td><span class="badge badge-${(g.gasto_fijo_variable || 'variable').toLowerCase()}">${escaparHTML(g.gasto_fijo_variable) || '—'}</span></td>
              <td>${g.gastos_con_tarjeta ? `<span class="badge badge-tarjeta" title="${escaparHTML(g.gastos_con_tarjeta)}">${escaparHTML(g.gastos_con_tarjeta)}</span>` : '—'}</td>
              <td>${renderizarCuotaBadge(g.cuotas)}</td>
              <td><span class="badge badge-${(g.prioridad || 'media').toLowerCase()}">${escaparHTML(g.prioridad) || '—'}</span></td>
              <td class="col-fecha">${formatearFecha(g.fecha_gasto)}</td>
              <td>
                <label class="checkbox-container">
                  <input type="checkbox" class="toggle-pagado" data-id="${g.id}" ${g.recaudado_pagado ? 'checked' : ''}>
                  <span class="checkmark"></span>
                </label>
              </td>
              <td class="acciones">
                <button class="btn-icon btn-notas" data-id="${g.id}" data-tipo="gasto" title="Notas">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                  ${g.notas ? '<span class="nota-badge">1</span>' : ''}
                </button>
                <button class="btn-icon btn-editar" data-id="${g.id}" title="Editar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button class="btn-icon btn-eliminar ${g.gasto_anual_id ? 'btn-bloqueado' : ''}" data-id="${g.id}" ${g.gasto_anual_id ? `data-ganual="${g.gasto_anual_id}"` : ''} title="${g.gasto_anual_id ? 'Eliminar desde Gastos anuales' : 'Eliminar'}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

function crearTablaGastosHTML(gastos) {
  const ordenados = [...gastos].sort((a, b) => (b.monto || 0) - (a.monto || 0));
  return `
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Monto</th>
            <th>Categoria</th>
            <th>Prioridad</th>
            <th>Fecha</th>
            <th>Pagado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${ordenados.map(g => `
            <tr class="${g.recaudado_pagado ? 'row-pagado' : ''}">
              <td>${renderizarIconoFilaGasto(g)}</td>
              <td class="monto">${formatearMoneda(g.monto)}</td>
              <td><span class="badge">${escaparHTML(g.tipo_de_gasto) || '—'}</span></td>
              <td><span class="badge badge-${(g.prioridad || 'media').toLowerCase()}">${escaparHTML(g.prioridad) || '—'}</span></td>
              <td class="col-fecha">${formatearFecha(g.fecha_gasto)}</td>
              <td>
                <label class="checkbox-container">
                  <input type="checkbox" class="toggle-pagado" data-id="${g.id}" ${g.recaudado_pagado ? 'checked' : ''}>
                  <span class="checkmark"></span>
                </label>
              </td>
              <td class="acciones">
                <button class="btn-icon btn-notas" data-id="${g.id}" data-tipo="gasto" title="Notas">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                  ${g.notas ? '<span class="nota-badge">1</span>' : ''}
                </button>
                <button class="btn-icon btn-editar" data-id="${g.id}" title="Editar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button class="btn-icon btn-eliminar ${g.gasto_anual_id ? 'btn-bloqueado' : ''}" data-id="${g.id}" ${g.gasto_anual_id ? `data-ganual="${g.gasto_anual_id}"` : ''} title="${g.gasto_anual_id ? 'Eliminar desde Gastos anuales' : 'Eliminar'}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

function crearTablaGastosTarjetaHTML(gastos) {
  const ordenados = [...gastos].sort((a, b) => (b.monto || 0) - (a.monto || 0));
  return `
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Monto</th>
            <th>Tarjeta</th>
            <th>Cuotas</th>
            <th>Categoria</th>
            <th>Tipo</th>
            <th>Fecha Real</th>
            <th>Pagado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${ordenados.map(g => `
            <tr class="${g.recaudado_pagado ? 'row-pagado' : ''}" data-id="${g.id}" data-tipo="gasto">
              <td>${renderizarIconoFilaGasto(g)}</td>
              <td class="monto">${formatearMoneda(g.monto)}</td>
              <td><span class="badge badge-tarjeta">${escaparHTML(g.gastos_con_tarjeta)}</span></td>
              <td>${renderizarCuotaBadge(g.cuotas)}</td>
              <td><span class="badge">${escaparHTML(g.tipo_de_gasto) || '—'}</span></td>
              <td><span class="badge badge-${(g.gasto_fijo_variable || 'variable').toLowerCase()}">${escaparHTML(g.gasto_fijo_variable) || '—'}</span></td>
              <td class="col-fecha">${formatearFecha(g.fecha_gasto)}</td>
              <td>
                <label class="checkbox-container">
                  <input type="checkbox" class="toggle-pagado" data-id="${g.id}" ${g.recaudado_pagado ? 'checked' : ''}>
                  <span class="checkmark"></span>
                </label>
              </td>
              <td class="acciones">
                <button class="btn-icon btn-notas" data-id="${g.id}" data-tipo="gasto" title="Notas">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                  ${g.notas ? '<span class="nota-badge">1</span>' : ''}
                </button>
                <button class="btn-icon btn-editar" data-id="${g.id}" title="Editar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button class="btn-icon btn-eliminar ${g.gasto_anual_id ? 'btn-bloqueado' : ''}" data-id="${g.id}" ${g.gasto_anual_id ? `data-ganual="${g.gasto_anual_id}"` : ''} title="${g.gasto_anual_id ? 'Eliminar desde Gastos anuales' : 'Eliminar'}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderizarTablaGastosTarjeta(gastos) {
  const container = document.getElementById('gastos-tarjeta-list');
  if (!gastos.length) {
    container.innerHTML = '<p class="empty-msg">No hay gastos con tarjeta para este periodo</p>';
    return;
  }

  const fijosList = gastos.filter(g => g.gasto_fijo_variable === 'Fijo');
  const variablesList = gastos.filter(g => g.gasto_fijo_variable === 'Variable');

  let html = '';

  if (fijosList.length) {
    html += `<h4 class="subsection-title">Fijos</h4>`;
    html += crearTablaGastosTarjetaHTML(fijosList);
  }
  if (variablesList.length) {
    html += `<h4 class="subsection-title">Variables</h4>`;
    html += crearTablaGastosTarjetaHTML(variablesList);
  }

  container.innerHTML = html;
  agregarEventosGastos(container);
}

function agregarEventosGastos(container) {
  container.querySelectorAll('.toggle-pagado').forEach(cb => {
    cb.addEventListener('change', async (e) => {
      const id = e.target.dataset.id;
      await togglePagadoGasto(id, e.target.checked);
      await recargarPaginaActual();
    });
  });

  container.querySelectorAll('.btn-editar').forEach(btn => {
    btn.addEventListener('click', () => abrirModalGasto(btn.dataset.id));
  });

  container.querySelectorAll('.btn-eliminar').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (btn.dataset.ganual) {
        mostrarToast('Este gasto proviene de un plan anual. Elimínalo desde Gastos anuales.', 'error');
        return;
      }
      if (confirm('Eliminar este gasto?')) {
        await eliminarGasto(btn.dataset.id);
        await recargarPaginaActual();
      }
    });
  });

  container.querySelectorAll('.btn-notas').forEach(btn => {
    btn.addEventListener('click', () => {
      abrirModalNotas(btn.dataset.id, btn.dataset.tipo);
    });
  });
}

function actualizarCorteInfo() {
  const el = document.getElementById('corte-info');
  if (!el) return;
  if (tarjetasCache.length === 0) {
    el.textContent = '';
    return;
  }
  const cortes = [...new Set(tarjetasCache.map(t => t.dia_corte))];
  if (cortes.length === 1) {
    el.textContent = `Corte: día ${cortes[0]}`;
  } else {
    el.textContent = `Cortes: ${tarjetasCache.map(t => `${t.nombre} día ${t.dia_corte}`).join(', ')}`;
  }
}

async function abrirModalGasto(id = null, preseleccionarTarjeta = false) {
  const modal = document.getElementById('modal-gasto');
  const form = document.getElementById('form-gasto');
  const titulo = document.getElementById('modal-gasto-titulo');
  const infoPeriodo = document.getElementById('info-periodo-gasto');

  // Poblar selects
  const selectCategoria = document.getElementById('gasto-categoria');
  selectCategoria.innerHTML = categoriasGasto.map(c =>
    `<option value="${c.nombre}">${c.nombre}</option>`
  ).join('');

  const selectTarjeta = document.getElementById('gasto-tarjeta');
  selectTarjeta.innerHTML = '<option value="">Sin tarjeta</option>' +
    tarjetasCache.map(t =>
      `<option value="${t.nombre}">${t.nombre}</option>`
    ).join('');

  if (id) {
    titulo.textContent = 'Editar Gasto';
    const { data } = await db.from('gastos').select('*').eq('id', id).single();
    if (data) {
      form.elements['gasto-id'].value = data.id;
      form.elements['gasto-nombre'].value = data.nombre || '';
      form.elements['gasto-monto'].value = data.monto || '';
      selectCategoria.value = data.tipo_de_gasto || '';
      form.elements['gasto-fijo-variable'].value = data.gasto_fijo_variable || 'Variable';
      selectTarjeta.value = data.gastos_con_tarjeta || '';
      form.elements['gasto-cuotas'].value = data.cuotas || '';
      form.elements['gasto-prioridad'].value = data.prioridad || 'Media';
      form.elements['gasto-fecha'].value = data.fecha_gasto || fechaHoy();
    }
  } else {
    titulo.textContent = 'Nuevo Gasto';
    form.reset();
    form.elements['gasto-id'].value = '';
    form.elements['gasto-fecha'].value = fechaHoy();
    form.elements['gasto-prioridad'].value = 'Media';
    form.elements['gasto-fijo-variable'].value = 'Variable';
    if (preseleccionarTarjeta && tarjetasCache.length > 0) {
      selectTarjeta.value = tarjetasCache[0].nombre;
    }
  }

  actualizarInfoPeriodoGasto();
  actualizarPreviewCuota();
  modal.classList.add('active');
}

function actualizarPreviewCuota() {
  const info = document.getElementById('gasto-monto-cuota-info');
  if (!info) return;
  const monto = Number(document.getElementById('gasto-monto').value);
  const cuotasStr = document.getElementById('gasto-cuotas').value.trim();
  const cuota = parsearCuotas(cuotasStr);
  if (!cuota || !monto || monto <= 0) {
    info.style.display = 'none';
    info.textContent = '';
    return;
  }
  const porCuota = Math.round(monto / cuota.total);
  info.textContent = `Monto por cuota: ${formatearMoneda(porCuota)} · se guardará este valor (cada una de las ${cuota.total} cuotas).`;
  info.style.display = '';
}

function actualizarInfoPeriodoGasto() {
  const form = document.getElementById('form-gasto');
  const fecha = form.elements['gasto-fecha'].value;
  const tarjeta = form.elements['gasto-tarjeta'].value;
  const infoPeriodo = document.getElementById('info-periodo-gasto');

  if (!fecha) {
    infoPeriodo.textContent = '';
    return;
  }

  const esTarjeta = tarjeta && tarjeta !== '';
  const tarjetaObj = esTarjeta ? tarjetasCache.find(t => t.nombre === tarjeta) : null;
  const diaCorte = tarjetaObj ? tarjetaObj.dia_corte : CONFIG.DIA_CORTE_DEFAULT;
  const { mes_periodo, anio_periodo } = calcularPeriodo(fecha, esTarjeta, diaCorte);
  infoPeriodo.textContent = `Se asigna a: ${nombreMes(mes_periodo)} ${anio_periodo}`;
  infoPeriodo.className = 'info-periodo';
}

function cerrarModalGasto() {
  document.getElementById('modal-gasto').classList.remove('active');
}

async function guardarGasto(e) {
  e.preventDefault();
  const form = e.target;
  const id = form.elements['gasto-id'].value;
  const datos = {
    nombre: form.elements['gasto-nombre'].value.trim(),
    monto: form.elements['gasto-monto'].value,
    tipo_de_gasto: form.elements['gasto-categoria'].value,
    gasto_fijo_variable: form.elements['gasto-fijo-variable'].value,
    gastos_con_tarjeta: form.elements['gasto-tarjeta'].value,
    cuotas: form.elements['gasto-cuotas'].value.trim(),
    prioridad: form.elements['gasto-prioridad'].value,
    fecha_gasto: form.elements['gasto-fecha'].value,
  };

  if (!datos.nombre || !datos.monto || !datos.fecha_gasto) {
    mostrarToast('Completa los campos obligatorios', 'error');
    return;
  }

  // Validar formato de cuotas
  if (datos.cuotas && !parsearCuotas(datos.cuotas)) {
    mostrarToast('Formato de cuotas invalido. Usa numero/numero (ej: 1/6)', 'error');
    return;
  }

  // Si tiene cuotas, forzar tipo Fijo y dividir el monto entre el total de cuotas
  if (datos.cuotas && parsearCuotas(datos.cuotas)) {
    if (datos.gasto_fijo_variable !== 'Fijo') {
      datos.gasto_fijo_variable = 'Fijo';
      mostrarToast('Los gastos con cuotas se registran como Fijo para el seguimiento automatico', 'info');
    }
    if (!id) {
      const cuota = parsearCuotas(datos.cuotas);
      const montoTotal = Number(datos.monto);
      if (cuota.total > 1 && montoTotal > 0) {
        const porCuota = Math.round(montoTotal / cuota.total);
        datos.monto = porCuota;
        mostrarToast(`Se guarda ${formatearMoneda(porCuota)} por cuota (total dividido entre ${cuota.total})`, 'info');
      }
    }
  }

  let resultado;
  if (id) {
    resultado = await actualizarGasto(id, datos);
  } else {
    resultado = await crearGasto(datos);

    // Si es nuevo y tiene cuotas, crear también en config_gastos_fijos para duplicación mensual
    if (resultado && datos.cuotas && parsearCuotas(datos.cuotas)) {
      const { error: errConfig } = await db
        .from('config_gastos_fijos')
        .insert({
          user_id: CONFIG.USER_ID,
          nombre: datos.nombre,
          monto: Number(datos.monto),
          tipo_de_gasto: datos.tipo_de_gasto,
          gastos_con_tarjeta: datos.gastos_con_tarjeta || null,
          cuotas: datos.cuotas,
          prioridad: datos.prioridad,
        });
      if (errConfig) {
        console.error('Error creando config gasto fijo para cuotas:', errConfig);
      }
    }
  }

  if (resultado === null && !id) return; // Cancelado por usuario (BUG-010)

  cerrarModalGasto();
  await recargarPaginaActual();
}
