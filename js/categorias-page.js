// ==================== PAGINA: CATEGORIAS (SETTINGS) ====================

let categoriasGastoCache = [];
let categoriasIngresoCache = [];

// Counts of how many gastos/ingresos use each category name (built once on load).
let usoCategoriasGasto = {};   // { [nombre]: count }
let usoCategoriasIngreso = {}; // { [nombre]: count }

// State for the delete-category modal
let categoriaPendienteEliminar = null; // { id, tipo, nombre, conteo }

const TABLA_POR_TIPO = {
  gasto: 'categorias_gasto',
  ingreso: 'categorias_ingreso',
};

const COLUMNA_USO_POR_TIPO = {
  gasto: { tabla: 'gastos', col: 'tipo_de_gasto' },
  ingreso: { tabla: 'ingresos', col: 'tipo_de_ingreso' },
};

// Categories created/used by other features. They cannot be edited or deleted
// because the corresponding flow (Gastos anuales, Control de deuda) depends
// on the exact name. Compared case-insensitive.
const CATEGORIAS_SISTEMA_GASTO = ['gasto anual', 'suscripciones', 'suscripcion', 'suscripción', 'subscripciones'];
const CATEGORIAS_SISTEMA_INGRESO = []; // none for now

function esCategoriaSistema(nombre, tipo) {
  if (!nombre) return false;
  const n = nombre.trim().toLowerCase();
  const lista = tipo === 'gasto' ? CATEGORIAS_SISTEMA_GASTO : CATEGORIAS_SISTEMA_INGRESO;
  return lista.includes(n);
}

// ==================== LOAD ====================

async function cargarCategoriasPage() {
  const [resGasto, resIngreso, resGastosUso, resIngresosUso] = await Promise.all([
    db.from('categorias_gasto').select('*').eq('user_id', CONFIG.USER_ID).order('nombre'),
    db.from('categorias_ingreso').select('*').eq('user_id', CONFIG.USER_ID).order('nombre'),
    db.from('gastos').select('tipo_de_gasto').eq('user_id', CONFIG.USER_ID),
    db.from('ingresos').select('tipo_de_ingreso').eq('user_id', CONFIG.USER_ID),
  ]);

  categoriasGastoCache = resGasto.data || [];
  categoriasIngresoCache = resIngreso.data || [];

  usoCategoriasGasto = contarUsos(resGastosUso.data || [], 'tipo_de_gasto');
  usoCategoriasIngreso = contarUsos(resIngresosUso.data || [], 'tipo_de_ingreso');

  renderizarListaCategorias(categoriasGastoCache, 'gasto', 'categorias-gasto-list');
  renderizarListaCategorias(categoriasIngresoCache, 'ingreso', 'categorias-ingreso-list');
}

function contarUsos(rows, col) {
  const out = {};
  for (const r of rows) {
    const k = r[col];
    if (!k) continue;
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}

// ==================== RENDER ====================

function renderizarListaCategorias(categorias, tipo, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!categorias.length) {
    container.innerHTML = '<p class="empty-msg">No hay categorías registradas. Creá la primera con el botón "+ Nueva".</p>';
    return;
  }

  const usoMap = tipo === 'gasto' ? usoCategoriasGasto : usoCategoriasIngreso;
  const sustantivo = tipo === 'gasto' ? 'gasto' : 'ingreso';

  container.innerHTML = `
    <div class="cat-list">
      ${categorias.map(c => {
        const conteo = usoMap[c.nombre] || 0;
        const usoLabel = conteo === 0
          ? 'Sin uso'
          : `${conteo} ${conteo === 1 ? sustantivo : sustantivo + 's'}`;
        const sistema = esCategoriaSistema(c.nombre, tipo);
        const dotBg = sistema ? 'var(--yellow)' : (escaparHTML(c.color) || '#3B82F6');
        const inactiveCls = c.activa ? '' : 'inactiva';
        const sistemaCls = sistema ? 'system' : '';
        const accionesHtml = sistema
          ? `<span class="chip yellow" title="Esta categoría la usa una función del sistema y no se puede editar ni eliminar.">Sistema</span>`
          : `
              <button class="btn-icon btn-editar-categoria" data-id="${c.id}" data-tipo="${tipo}" title="Editar">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button class="btn-icon danger btn-eliminar-categoria" data-id="${c.id}" data-tipo="${tipo}" title="Eliminar">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              </button>`;
        const togglehtml = sistema
          ? `<span class="cat-row-locked" title="Categoría de sistema · siempre activa"></span>`
          : `<label class="toggle" title="${c.activa ? 'Activa' : 'Inactiva'}">
              <input type="checkbox" class="toggle-categoria-activa" data-id="${c.id}" data-tipo="${tipo}" ${c.activa ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>`;
        return `
          <div class="cat-row ${inactiveCls} ${sistemaCls}" data-id="${c.id}" data-tipo="${tipo}">
            <span class="cat-row-dot" style="background:${dotBg};"></span>
            <div>
              <div class="cat-row-name">${escaparHTML(c.nombre) || '—'}</div>
              <div class="cat-row-meta">${sistema ? 'Categoría usada por el sistema' : (escaparHTML(c.color) || '—')}</div>
            </div>
            <span class="cat-row-uso">${usoLabel}</span>
            ${togglehtml}
            <div class="cat-row-actions">${accionesHtml}</div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('.toggle-categoria-activa').forEach(cb => {
    cb.addEventListener('change', async (e) => {
      const ok = await toggleActivaCategoria(e.target.dataset.id, e.target.dataset.tipo, e.target.checked);
      if (ok) await cargarCategoriasPage();
    });
  });

  container.querySelectorAll('.btn-editar-categoria').forEach(btn => {
    btn.addEventListener('click', () => abrirModalCategoria(btn.dataset.tipo, btn.dataset.id));
  });

  container.querySelectorAll('.btn-eliminar-categoria').forEach(btn => {
    btn.addEventListener('click', () => abrirModalEliminarCategoria(btn.dataset.tipo, btn.dataset.id));
  });
}

// ==================== CREATE / EDIT ====================

function abrirModalCategoria(tipo, id = null) {
  const modal = document.getElementById('modal-categoria');
  const form = document.getElementById('form-categoria');
  const titulo = document.getElementById('modal-categoria-titulo');
  const help = document.getElementById('categoria-nombre-help');

  form.elements['categoria-id'].value = '';
  form.elements['categoria-tipo'].value = tipo;
  form.elements['categoria-nombre'].value = '';
  form.elements['categoria-color'].value = '#3B82F6';

  const cache = tipo === 'gasto' ? categoriasGastoCache : categoriasIngresoCache;
  if (id) {
    const cat = cache.find(c => c.id === id);
    if (cat && esCategoriaSistema(cat.nombre, tipo)) {
      mostrarToast('Esta categoría la usa el sistema y no se puede editar', 'error');
      return;
    }
    if (cat) {
      form.elements['categoria-id'].value = cat.id;
      form.elements['categoria-nombre'].value = cat.nombre || '';
      form.elements['categoria-color'].value = cat.color || '#3B82F6';
    }
    titulo.textContent = `Editar categoría de ${tipo === 'gasto' ? 'gasto' : 'ingreso'}`;
    if (help) help.style.display = '';
  } else {
    titulo.textContent = `Nueva categoría de ${tipo === 'gasto' ? 'gasto' : 'ingreso'}`;
    if (help) help.style.display = 'none';
  }

  modal.classList.add('active');
}

function cerrarModalCategoria() {
  document.getElementById('modal-categoria').classList.remove('active');
}

async function guardarCategoria(e) {
  e.preventDefault();
  const form = e.target;
  const id = form.elements['categoria-id'].value;
  const tipo = form.elements['categoria-tipo'].value;
  const nombre = form.elements['categoria-nombre'].value.trim();
  const color = form.elements['categoria-color'].value;
  const tabla = TABLA_POR_TIPO[tipo];

  if (!nombre) {
    mostrarToast('El nombre es obligatorio', 'error');
    return;
  }

  const cache = tipo === 'gasto' ? categoriasGastoCache : categoriasIngresoCache;
  const duplicada = cache.find(c =>
    c.nombre && c.nombre.toLowerCase() === nombre.toLowerCase() && c.id !== id
  );
  if (duplicada) {
    mostrarToast('Ya existe una categoría con ese nombre', 'error');
    return;
  }

  if (id) {
    // EDIT — capture old name for cascade rename
    const original = cache.find(c => c.id === id);
    const oldName = original ? original.nombre : null;

    const { error } = await db.from(tabla)
      .update({ nombre, color })
      .eq('id', id);
    if (error) {
      console.error('Error actualizando categoria:', error);
      mostrarToast('Error al actualizar la categoría', 'error');
      return;
    }

    // Cascade rename across the related table when the name changes.
    if (oldName && oldName !== nombre) {
      const ok = await renombrarUsosCategoria(tipo, oldName, nombre);
      if (!ok) {
        mostrarToast('Categoría renombrada, pero algunos registros no se actualizaron', 'error');
      } else {
        mostrarToast(`Categoría "${oldName}" → "${nombre}" actualizada en todos los registros`);
      }
    } else {
      mostrarToast('Categoría actualizada');
    }
  } else {
    // CREATE
    const { error } = await db.from(tabla).insert({
      user_id: CONFIG.USER_ID,
      nombre,
      color,
      activa: true,
    });
    if (error) {
      console.error('Error creando categoria:', error);
      mostrarToast('Error al crear la categoría', 'error');
      return;
    }
    mostrarToast('Categoría creada');
  }

  cerrarModalCategoria();
  await cargarCategoriasPage();
}

// Cascade rename: update the related transactions table to use the new category name.
async function renombrarUsosCategoria(tipo, oldName, newName) {
  const meta = COLUMNA_USO_POR_TIPO[tipo];
  if (!meta) return true;
  const { error } = await db.from(meta.tabla)
    .update({ [meta.col]: newName })
    .eq('user_id', CONFIG.USER_ID)
    .eq(meta.col, oldName);
  if (error) {
    console.error(`Error renombrando ${meta.col} en ${meta.tabla}:`, error);
    return false;
  }
  return true;
}

// ==================== ACTIVA TOGGLE ====================

async function toggleActivaCategoria(id, tipo, estado) {
  const tabla = TABLA_POR_TIPO[tipo];
  const { error } = await db.from(tabla).update({ activa: estado }).eq('id', id);
  if (error) {
    console.error('Error actualizando estado:', error);
    mostrarToast('Error al cambiar el estado', 'error');
    return false;
  }
  mostrarToast(estado ? 'Categoría activada' : 'Categoría desactivada');
  return true;
}

// ==================== DELETE WITH REASSIGN ====================

function abrirModalEliminarCategoria(tipo, id) {
  const cache = tipo === 'gasto' ? categoriasGastoCache : categoriasIngresoCache;
  const cat = cache.find(c => c.id === id);
  if (!cat) return;
  if (esCategoriaSistema(cat.nombre, tipo)) {
    mostrarToast('Esta categoría la usa el sistema y no se puede eliminar', 'error');
    return;
  }

  const usoMap = tipo === 'gasto' ? usoCategoriasGasto : usoCategoriasIngreso;
  const conteo = usoMap[cat.nombre] || 0;
  const sustantivo = tipo === 'gasto' ? 'gasto' : 'ingreso';

  categoriaPendienteEliminar = { id: cat.id, tipo, nombre: cat.nombre, conteo };

  const modal = document.getElementById('modal-eliminar-categoria');
  const warning = document.getElementById('eliminar-categoria-warning');
  const detail = document.getElementById('eliminar-categoria-detail');
  const reasignarGroup = document.getElementById('reasignar-group');
  const select = document.getElementById('reasignar-destino');

  warning.textContent = `¿Eliminar la categoría "${cat.nombre}"?`;

  if (conteo === 0) {
    detail.textContent = 'Ningún registro la usa. Esta acción no se puede deshacer.';
    reasignarGroup.style.display = 'none';
  } else {
    detail.textContent = `Hay ${conteo} ${conteo === 1 ? sustantivo : sustantivo + 's'} que usan esta categoría. Elige qué hacer con esos registros:`;
    reasignarGroup.style.display = '';
    // Build options: other categories of same tipo + "Sin categoría"
    const otras = cache.filter(c => c.id !== cat.id);
    select.innerHTML = '<option value="">Sin categoría (vacío)</option>' +
      otras.map(c => `<option value="${escaparHTML(c.nombre)}">${escaparHTML(c.nombre)}</option>`).join('');
  }

  modal.classList.add('active');
}

function cerrarModalEliminarCategoria() {
  document.getElementById('modal-eliminar-categoria').classList.remove('active');
  categoriaPendienteEliminar = null;
}

async function confirmarEliminarCategoria() {
  if (!categoriaPendienteEliminar) return;
  const { id, tipo, nombre, conteo } = categoriaPendienteEliminar;
  const tabla = TABLA_POR_TIPO[tipo];
  const meta = COLUMNA_USO_POR_TIPO[tipo];

  // Reassign first if there are usages
  if (conteo > 0 && meta) {
    const destino = document.getElementById('reasignar-destino').value || '';
    const { error: reasignError } = await db.from(meta.tabla)
      .update({ [meta.col]: destino || null })
      .eq('user_id', CONFIG.USER_ID)
      .eq(meta.col, nombre);
    if (reasignError) {
      console.error('Error reasignando registros:', reasignError);
      mostrarToast('Error al reasignar los registros. No se eliminó la categoría.', 'error');
      return;
    }
  }

  // Delete the category row
  const { error: delError } = await db.from(tabla).delete().eq('id', id);
  if (delError) {
    console.error('Error eliminando categoria:', delError);
    mostrarToast('Error al eliminar la categoría', 'error');
    return;
  }

  mostrarToast(`Categoría "${nombre}" eliminada`);
  cerrarModalEliminarCategoria();
  await cargarCategoriasPage();
}

// ==================== INIT ====================

function inicializarPaginaCategorias() {
  document.getElementById('btn-nueva-categoria-gasto')
    .addEventListener('click', () => abrirModalCategoria('gasto'));
  document.getElementById('btn-nueva-categoria-ingreso')
    .addEventListener('click', () => abrirModalCategoria('ingreso'));

  document.getElementById('form-categoria').addEventListener('submit', guardarCategoria);
  document.getElementById('btn-cerrar-modal-categoria').addEventListener('click', cerrarModalCategoria);
  document.getElementById('btn-cancelar-categoria').addEventListener('click', cerrarModalCategoria);

  document.getElementById('btn-cerrar-modal-eliminar-categoria').addEventListener('click', cerrarModalEliminarCategoria);
  document.getElementById('btn-cancelar-eliminar-categoria').addEventListener('click', cerrarModalEliminarCategoria);
  document.getElementById('btn-confirmar-eliminar-categoria').addEventListener('click', confirmarEliminarCategoria);
}
