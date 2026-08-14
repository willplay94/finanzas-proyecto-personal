let categoriasIngreso = [];
let ingresosMesCache = [];

async function cargarCategoriasIngreso() {
  const { data } = await db
    .from('categorias_ingreso')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .eq('activa', true)
    .order('nombre');
  categoriasIngreso = data || [];
  return categoriasIngreso;
}

async function obtenerIngresosMes(anio, mes) {
  const { data, error } = await db
    .from('ingresos')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .eq('anio_periodo', anio)
    .eq('mes_periodo', mes)
    .order('fecha_ingreso', { ascending: false });

  if (error) {
    console.error('Error cargando ingresos:', error);
    return [];
  }
  return data || [];
}

async function crearIngreso(datos) {
  const d = new Date(datos.fecha_ingreso + 'T00:00:00');
  const mes_periodo = d.getMonth() + 1;
  const anio_periodo = d.getFullYear();

  await asegurarPeriodoExiste(anio_periodo, mes_periodo);

  const { data, error } = await db
    .from('ingresos')
    .insert({
      user_id: CONFIG.USER_ID,
      nombre: datos.nombre,
      monto: Number(datos.monto),
      tipo_de_ingreso: datos.tipo_de_ingreso,
      ingreso_fijo_variable: datos.ingreso_fijo_variable,
      recaudado_pagado: false,
      fecha_ingreso: datos.fecha_ingreso,
      mes_periodo,
      anio_periodo,
    })
    .select();

  if (error) {
    console.error('Error creando ingreso:', error);
    mostrarToast('Error al crear ingreso', 'error');
    return null;
  }

  mostrarToast('Ingreso creado');
  if (window.DatosGraficos) window.DatosGraficos.invalidarCacheHistoricos();
  return data?.[0] || null;
}

async function actualizarIngreso(id, datos) {
  const d = new Date(datos.fecha_ingreso + 'T00:00:00');
  const mes_periodo = d.getMonth() + 1;
  const anio_periodo = d.getFullYear();

  await asegurarPeriodoExiste(anio_periodo, mes_periodo);

  const { error } = await db
    .from('ingresos')
    .update({
      nombre: datos.nombre,
      monto: Number(datos.monto),
      tipo_de_ingreso: datos.tipo_de_ingreso,
      ingreso_fijo_variable: datos.ingreso_fijo_variable,
      fecha_ingreso: datos.fecha_ingreso,
      mes_periodo,
      anio_periodo,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) {
    console.error('Error actualizando ingreso:', error);
    mostrarToast('Error al actualizar ingreso', 'error');
    return false;
  }

  mostrarToast('Ingreso actualizado');
  if (window.DatosGraficos) window.DatosGraficos.invalidarCacheHistoricos();
  return true;
}

async function eliminarIngreso(id) {
  const { error } = await db.from('ingresos').delete().eq('id', id);
  if (error) {
    console.error('Error eliminando ingreso:', error);
    mostrarToast('Error al eliminar ingreso', 'error');
    return false;
  }
  mostrarToast('Ingreso eliminado');
  if (window.DatosGraficos) window.DatosGraficos.invalidarCacheHistoricos();
  return true;
}

async function toggleRecibidoIngreso(id, estado) {
  const { error } = await db
    .from('ingresos')
    .update({ recaudado_pagado: estado, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) {
    console.error('Error:', error);
    return false;
  }
  if (window.DatosGraficos) window.DatosGraficos.invalidarCacheHistoricos();
  return true;
}

function renderizarTablaIngresos(ingresos, filtroTipo) {
  const container = document.getElementById('ingresos-list');
  if (!ingresos.length) {
    container.innerHTML = '<p class="empty-msg">No hay ingresos registrados</p>';
    return;
  }

  let html = '';

  if (filtroTipo) {
    html += crearTablaIngresosHTML(ingresos);
  } else {
    const fijos = ingresos.filter(i => i.ingreso_fijo_variable === 'Fijo');
    const variables = ingresos.filter(i => i.ingreso_fijo_variable === 'Variable');

    if (fijos.length) {
      html += `<h4 class="subsection-title">Fijos</h4>`;
      html += crearTablaIngresosHTML(fijos);
    }
    if (variables.length) {
      html += `<h4 class="subsection-title">Variables</h4>`;
      html += crearTablaIngresosHTML(variables);
    }
  }

  // Total general
  const totalMonto = ingresos.reduce((sum, i) => sum + (i.monto || 0), 0);
  html += `<div class="tabla-total">
    <span class="total-label">Total:</span>
    <span class="total-valor">${formatearMoneda(totalMonto)}</span>
  </div>`;

  container.innerHTML = html;

  container.querySelectorAll('.toggle-recibido').forEach(cb => {
    cb.addEventListener('change', async (e) => {
      await toggleRecibidoIngreso(e.target.dataset.id, e.target.checked);
      await recargarPaginaActual();
    });
  });

  container.querySelectorAll('.btn-editar-ingreso').forEach(btn => {
    btn.addEventListener('click', () => abrirModalIngreso(btn.dataset.id));
  });

  container.querySelectorAll('.btn-eliminar-ingreso').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (confirm('Eliminar este ingreso?')) {
        await eliminarIngreso(btn.dataset.id);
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

function poblarFiltrosIngresos(ingresos) {
  // Preservar la selección actual del filtro de categoría — los demás filtros
  // (tipo, recibido, búsqueda) son listas estáticas y mantienen su valor.
  const selectCat = document.getElementById('filtro-ingreso-categoria');
  const prev = selectCat.value;
  const cats = [...new Set(ingresos.map(i => i.tipo_de_ingreso).filter(Boolean))].sort();
  selectCat.innerHTML = '<option value="">Todas las categorias</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
  selectCat.value = cats.includes(prev) ? prev : '';
}

function aplicarFiltrosIngresos() {
  const categoria = document.getElementById('filtro-ingreso-categoria').value;
  const tipo = document.getElementById('filtro-ingreso-tipo').value;
  const recibido = document.getElementById('filtro-ingreso-recibido').value;
  const texto = (document.getElementById('buscar-ingreso')?.value || '').trim().toLowerCase();

  let filtrados = ingresosMesCache;
  if (categoria) filtrados = filtrados.filter(i => i.tipo_de_ingreso === categoria);
  if (tipo) filtrados = filtrados.filter(i => i.ingreso_fijo_variable === tipo);
  if (recibido === 'recibido') filtrados = filtrados.filter(i => i.recaudado_pagado === true);
  if (recibido === 'no_recibido') filtrados = filtrados.filter(i => i.recaudado_pagado !== true);
  if (texto) filtrados = filtrados.filter(i => (i.nombre || '').toLowerCase().includes(texto));

  renderizarTablaIngresos(filtrados, tipo);
}

function crearTablaIngresosHTML(ingresos) {
  const ordenados = [...ingresos].sort((a, b) => (b.monto || 0) - (a.monto || 0));
  return `
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Monto</th>
            <th>Categoria</th>
            <th>Tipo</th>
            <th>Fecha</th>
            <th>Recibido</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${ordenados.map(i => `
            <tr class="${i.recaudado_pagado ? 'row-pagado' : ''}" data-id="${i.id}" data-tipo="ingreso">
              <td>${renderizarIconoFila(i.nombre, 'green')}</td>
              <td class="monto">${formatearMoneda(i.monto)}</td>
              <td><span class="badge">${escaparHTML(i.tipo_de_ingreso) || '—'}</span></td>
              <td><span class="badge badge-${(i.ingreso_fijo_variable || 'variable').toLowerCase()}">${escaparHTML(i.ingreso_fijo_variable) || '—'}</span></td>
              <td class="col-fecha">${formatearFecha(i.fecha_ingreso)}</td>
              <td>
                <label class="checkbox-container">
                  <input type="checkbox" class="toggle-recibido" data-id="${i.id}" ${i.recaudado_pagado ? 'checked' : ''}>
                  <span class="checkmark"></span>
                </label>
              </td>
              <td class="acciones">
                <button class="btn-icon btn-notas" data-id="${i.id}" data-tipo="ingreso" title="Notas">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                  ${i.notas ? '<span class="nota-badge">1</span>' : ''}
                </button>
                <button class="btn-icon btn-editar-ingreso" data-id="${i.id}" title="Editar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button class="btn-icon btn-eliminar-ingreso" data-id="${i.id}" title="Eliminar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

async function abrirModalIngreso(id = null) {
  const modal = document.getElementById('modal-ingreso');
  const form = document.getElementById('form-ingreso');
  const titulo = document.getElementById('modal-ingreso-titulo');

  const selectCategoria = document.getElementById('ingreso-categoria');
  selectCategoria.innerHTML = categoriasIngreso.map(c =>
    `<option value="${c.nombre}">${c.nombre}</option>`
  ).join('');

  if (id) {
    titulo.textContent = 'Editar Ingreso';
    const { data } = await db.from('ingresos').select('*').eq('id', id).single();
    if (data) {
      form.elements['ingreso-id'].value = data.id;
      form.elements['ingreso-nombre'].value = data.nombre || '';
      form.elements['ingreso-monto'].value = data.monto || '';
      selectCategoria.value = data.tipo_de_ingreso || '';
      form.elements['ingreso-fijo-variable'].value = data.ingreso_fijo_variable || 'Variable';
      form.elements['ingreso-fecha'].value = data.fecha_ingreso || fechaHoy();
    }
  } else {
    titulo.textContent = 'Nuevo Ingreso';
    form.reset();
    form.elements['ingreso-id'].value = '';
    form.elements['ingreso-fecha'].value = fechaHoy();
    form.elements['ingreso-fijo-variable'].value = 'Variable';
  }

  modal.classList.add('active');
}

function cerrarModalIngreso() {
  document.getElementById('modal-ingreso').classList.remove('active');
}

async function guardarIngreso(e) {
  e.preventDefault();
  const form = e.target;
  const id = form.elements['ingreso-id'].value;
  const datos = {
    nombre: form.elements['ingreso-nombre'].value.trim(),
    monto: form.elements['ingreso-monto'].value,
    tipo_de_ingreso: form.elements['ingreso-categoria'].value,
    ingreso_fijo_variable: form.elements['ingreso-fijo-variable'].value,
    fecha_ingreso: form.elements['ingreso-fecha'].value,
  };

  if (!datos.nombre || !datos.monto || !datos.fecha_ingreso) {
    mostrarToast('Completa los campos obligatorios', 'error');
    return;
  }

  if (id) {
    await actualizarIngreso(id, datos);
  } else {
    await crearIngreso(datos);
  }

  cerrarModalIngreso();
  await recargarPaginaActual();
}
