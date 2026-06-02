let paginaActual = 'dashboard';

async function inicializarApp() {
  try {
    // Auth guard
    const { data: { session } } = await db.auth.getSession();
    if (!session) {
      window.location.href = 'login.html';
      return;
    }
    CONFIG.USER_ID = session.user.id;
    document.getElementById('user-email-text').textContent = session.user.email;

    // Inject sidebar HTML and initialize sidebar
    document.getElementById('sidebar').innerHTML = getSidebarHTML();
    await inicializarSidebar();

    await Promise.all([
      cargarPeriodos(),
      cargarCategoriasGasto(),
      cargarCategoriasIngreso(),
      cargarTarjetas(),
    ]);

    if (periodosCache.length > 0) {
      periodoActual = periodosCache[0];
    }

    renderizarSelectorPeriodo();
    actualizarCorteInfo();
    await cargarDashboard();

    // ---- Toolbar tabs (General / Tarjetas) ----
    document.querySelectorAll('.toolbar-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        navegarA(tab.dataset.page);
      });
    });

    // ---- Eventos de modales de gastos e ingresos ----
    document.getElementById('form-gasto').addEventListener('submit', guardarGasto);
    document.getElementById('form-ingreso').addEventListener('submit', guardarIngreso);

    document.getElementById('btn-nuevo-gasto').addEventListener('click', () => abrirModalGasto());
    document.getElementById('btn-nuevo-ingreso').addEventListener('click', () => abrirModalIngreso());

    document.getElementById('btn-cerrar-modal-gasto').addEventListener('click', cerrarModalGasto);
    document.getElementById('btn-cerrar-modal-ingreso').addEventListener('click', cerrarModalIngreso);
    document.getElementById('btn-cancelar-gasto').addEventListener('click', cerrarModalGasto);
    document.getElementById('btn-cancelar-ingreso').addEventListener('click', cerrarModalIngreso);

    // ---- Eventos modal de notas ----
    document.getElementById('btn-cerrar-modal-notas').addEventListener('click', cerrarModalNotas);
    document.getElementById('btn-cancelar-nota').addEventListener('click', cerrarModalNotas);
    document.getElementById('btn-guardar-nota').addEventListener('click', guardarNota);
    document.getElementById('btn-eliminar-nota').addEventListener('click', eliminarNota);

    // Actualizar info de periodo al cambiar fecha o tarjeta
    document.getElementById('gasto-fecha').addEventListener('change', actualizarInfoPeriodoGasto);
    document.getElementById('gasto-tarjeta').addEventListener('change', actualizarInfoPeriodoGasto);

    // Preview de monto por cuota al cambiar monto o cuotas
    document.getElementById('gasto-monto').addEventListener('input', actualizarPreviewCuota);
    document.getElementById('gasto-cuotas').addEventListener('input', actualizarPreviewCuota);

    // ---- Eventos pagina tarjetas ----
    document.getElementById('btn-nueva-tarjeta').addEventListener('click', () => abrirModalTarjeta());
    document.getElementById('form-tarjeta').addEventListener('submit', guardarTarjeta);
    document.getElementById('btn-cerrar-modal-tarjeta').addEventListener('click', cerrarModalTarjeta);
    document.getElementById('btn-cancelar-tarjeta').addEventListener('click', cerrarModalTarjeta);
    document.getElementById('btn-nuevo-gasto-tarjeta-page').addEventListener('click', () => {
      abrirModalGasto(null, true);
    });

    // ---- Filtros dashboard ----
    document.getElementById('filtro-gasto-categoria').addEventListener('change', aplicarFiltrosGastos);
    document.getElementById('filtro-gasto-tipo').addEventListener('change', aplicarFiltrosGastos);
    document.getElementById('filtro-gasto-pagado').addEventListener('change', aplicarFiltrosGastos);
    document.getElementById('filtro-gasto-prioridad').addEventListener('change', aplicarFiltrosGastos);
    document.getElementById('filtro-ingreso-categoria').addEventListener('change', aplicarFiltrosIngresos);
    document.getElementById('filtro-ingreso-tipo').addEventListener('change', aplicarFiltrosIngresos);
    document.getElementById('filtro-ingreso-recibido').addEventListener('change', aplicarFiltrosIngresos);
    document.getElementById('buscar-gasto').addEventListener('input', aplicarFiltrosGastos);
    document.getElementById('buscar-ingreso').addEventListener('input', aplicarFiltrosIngresos);

    // ---- Filtros tarjetas ----
    document.getElementById('filtro-tarjeta-categoria').addEventListener('change', aplicarFiltrosTarjetas);
    document.getElementById('filtro-tarjeta-tipo').addEventListener('change', aplicarFiltrosTarjetas);
    document.getElementById('filtro-tarjeta-nombre').addEventListener('change', aplicarFiltrosTarjetas);
    document.getElementById('filtro-tarjeta-pagado').addEventListener('change', aplicarFiltrosTarjetas);
    document.getElementById('buscar-tarjeta').addEventListener('input', aplicarFiltrosTarjetas);

    // ---- Sidebar action buttons ----
    document.getElementById('btn-nuevo-mes').addEventListener('click', abrirModalNuevoMes);
    document.getElementById('form-nuevo-mes').addEventListener('submit', guardarNuevoMes);
    document.getElementById('btn-cerrar-modal-nuevo-mes').addEventListener('click', cerrarModalNuevoMes);
    document.getElementById('btn-cancelar-nuevo-mes').addEventListener('click', cerrarModalNuevoMes);

    document.getElementById('btn-eliminar-mes').addEventListener('click', abrirModalEliminarMes);
    document.getElementById('btn-confirmar-eliminar-mes').addEventListener('click', confirmarEliminarMes);
    document.getElementById('btn-cerrar-modal-eliminar-mes').addEventListener('click', cerrarModalEliminarMes);
    document.getElementById('btn-cancelar-eliminar-mes').addEventListener('click', cerrarModalEliminarMes);

    // ---- Search bar ----
    document.getElementById('search-input').addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase();
      document.querySelectorAll('.page-content.active .data-table tbody tr').forEach(row => {
        const nombre = row.cells[0]?.textContent?.toLowerCase() || '';
        row.style.display = nombre.includes(query) ? '' : 'none';
      });
    });

  } catch (err) {
    console.error('Error inicializando app:', err);
    mostrarToast('Error al cargar la aplicacion', 'error');
  }
}

// ==================== NAVEGACION ====================

function navegarA(pagina) {
  paginaActual = pagina;

  // Update toolbar tabs
  document.querySelectorAll('.toolbar-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.page === pagina);
  });

  // Show/hide pages
  document.querySelectorAll('.page-content').forEach(page => {
    page.classList.remove('active');
  });
  document.getElementById(`page-${pagina}`).classList.add('active');

  // Clear search
  const searchInput = document.getElementById('search-input');
  if (searchInput) searchInput.value = '';

  // Load page content
  if (pagina === 'dashboard') {
    cargarDashboard();
  } else if (pagina === 'tarjetas') {
    cargarPaginaTarjetas();
  }
}

// Recargar la pagina activa (util despues de guardar datos)
async function recargarPaginaActual() {
  if (paginaActual === 'dashboard') {
    await cargarDashboard();
  } else if (paginaActual === 'tarjetas') {
    await cargarPaginaTarjetas();
  }
}

// ==================== NOTAS ====================

function abrirModalNotas(id, tipo) {
  const overlay = document.getElementById('modal-notas');
  const textarea = document.getElementById('nota-texto');
  const btnEliminar = document.getElementById('btn-eliminar-nota');

  document.getElementById('nota-registro-id').value = id;
  document.getElementById('nota-registro-tipo').value = tipo;

  // Buscar nota existente en cache
  let registro = null;
  if (tipo === 'gasto') {
    registro = gastosMesCache.find(g => g.id === id) || gastosTarjetaCache.find(g => g.id === id);
  } else {
    registro = ingresosMesCache.find(i => i.id === id);
  }

  const notaExistente = registro ? registro.notas : '';
  textarea.value = notaExistente || '';
  btnEliminar.style.display = notaExistente ? 'inline-flex' : 'none';

  overlay.classList.add('active');
  textarea.focus();
}

function cerrarModalNotas() {
  document.getElementById('modal-notas').classList.remove('active');
}

async function guardarNota() {
  const id = document.getElementById('nota-registro-id').value;
  const tipo = document.getElementById('nota-registro-tipo').value;
  const texto = document.getElementById('nota-texto').value.trim();
  const tabla = tipo === 'gasto' ? 'gastos' : 'ingresos';

  const { error } = await db.from(tabla).update({ notas: texto || null }).eq('id', id);
  if (error) {
    mostrarToast('Error al guardar nota', 'error');
    return;
  }

  sincronizarNotaEnCaches(id, tipo, texto || null);

  mostrarToast('Nota guardada');
  cerrarModalNotas();
  await recargarPaginaActual();
}

async function eliminarNota() {
  const id = document.getElementById('nota-registro-id').value;
  const tipo = document.getElementById('nota-registro-tipo').value;
  const tabla = tipo === 'gasto' ? 'gastos' : 'ingresos';

  const { error } = await db.from(tabla).update({ notas: null }).eq('id', id);
  if (error) {
    mostrarToast('Error al eliminar nota', 'error');
    return;
  }

  sincronizarNotaEnCaches(id, tipo, null);

  mostrarToast('Nota eliminada');
  cerrarModalNotas();
  await recargarPaginaActual();
}

function sincronizarNotaEnCaches(id, tipo, nuevoTexto) {
  if (tipo === 'gasto') {
    const reg1 = gastosMesCache.find(g => g.id === id);
    if (reg1) reg1.notas = nuevoTexto;
    const reg2 = gastosTarjetaCache.find(g => g.id === id);
    if (reg2) reg2.notas = nuevoTexto;
  } else {
    const reg = ingresosMesCache.find(i => i.id === id);
    if (reg) reg.notas = nuevoTexto;
  }
}

// ==================== DASHBOARD ====================

async function cargarDashboard() {
  const emptyMsg = document.getElementById('dashboard-empty-msg');
  const sections = document.querySelectorAll('#page-dashboard .cards-grid, #page-dashboard .charts-grid, #page-dashboard .section');

  if (!periodoActual) {
    sections.forEach(s => s.style.display = 'none');
    if (emptyMsg) emptyMsg.style.display = 'flex';
    return;
  }

  if (emptyMsg) emptyMsg.style.display = 'none';
  sections.forEach(s => s.style.display = '');

  const { anio, mes } = periodoActual;

  // Cargar datos en paralelo
  const [gastos, ingresos, balanceData] = await Promise.all([
    obtenerGastosMes(anio, mes),
    obtenerIngresosMes(anio, mes),
    db.rpc('balance_mensual', {
      p_user_id: CONFIG.USER_ID,
      p_anio: anio,
      p_mes: mes,
    }),
  ]);

  if (balanceData.error) {
    console.error('Error cargando balance:', balanceData.error);
    mostrarToast('Error al cargar balance del mes', 'error');
  }

  const balance = balanceData.data && balanceData.data[0] ? balanceData.data[0] : {
    total_ingresos: 0,
    total_gastos_sin_tarjeta: 0,
    total_gastos_tarjeta: 0,
    total_gastos: 0,
    balance: 0,
  };

  // Actualizar cards (3 cards only)
  actualizarCard('card-ingresos', balance.total_ingresos);
  actualizarCard('card-total-gastos', balance.total_gastos);
  actualizarCardBalance('card-balance', balance.balance);

  // Update sidebar balance card with the period's balance
  if (typeof actualizarSidebarBalance === 'function') {
    actualizarSidebarBalance({
      totalIngresos: Number(balance.total_ingresos) || 0,
      totalGastos: Number(balance.total_gastos) || 0,
      etiquetaPeriodo: `Balance · ${nombreMes(mes)} ${anio}`,
    });
  }

  // Guardar en cache y renderizar respetando los filtros activos.
  // Importante: renderizar via aplicarFiltros*() (no directo) para que un
  // filtro activo sobreviva a recargas por toggle pagado / editar / eliminar.
  gastosMesCache = gastos;
  ingresosMesCache = ingresos;
  poblarFiltrosGastos(gastos);
  poblarFiltrosIngresos(ingresos);
  aplicarFiltrosGastos();
  aplicarFiltrosIngresos();

  // Renderizar graficos
  renderizarGraficos(gastos);
}

function actualizarCard(id, valor) {
  const el = document.getElementById(id);
  if (el) {
    el.querySelector('.card-value').textContent = formatearMoneda(valor);
  }
}

function actualizarCardBalance(id, valor) {
  const el = document.getElementById(id);
  if (el) {
    el.querySelector('.card-value').textContent = formatearMoneda(valor);
    el.classList.remove('positivo', 'negativo');
    el.classList.add(valor >= 0 ? 'positivo' : 'negativo');
  }
}

// ==================== NUEVO MES ====================

function abrirModalNuevoMes() {
  const modal = document.getElementById('modal-nuevo-mes');
  const form = document.getElementById('form-nuevo-mes');
  form.reset();

  // Pre-llenar con el mes siguiente al actual
  const hoy = new Date();
  let mesSugerido = hoy.getMonth() + 2;
  let anioSugerido = hoy.getFullYear();
  if (mesSugerido > 12) {
    mesSugerido = 1;
    anioSugerido++;
  }

  form.elements['nuevo-mes-mes'].value = mesSugerido;
  form.elements['nuevo-mes-anio'].value = anioSugerido;

  modal.classList.add('active');
}

function cerrarModalNuevoMes() {
  document.getElementById('modal-nuevo-mes').classList.remove('active');
}

async function guardarNuevoMes(e) {
  e.preventDefault();
  const form = e.target;
  const mes = Number(form.elements['nuevo-mes-mes'].value);
  const anio = Number(form.elements['nuevo-mes-anio'].value);

  if (!mes || !anio) {
    mostrarToast('Completa mes y ano', 'error');
    return;
  }

  // Verificar si ya existe
  const existe = periodosCache.some(p => p.anio === anio && p.mes === mes);
  if (existe) {
    mostrarToast(`${nombreMes(mes)} ${anio} ya existe`, 'error');
    return;
  }

  const exito = await asegurarPeriodoExiste(anio, mes);
  if (exito) {
    periodoActual = periodosCache.find(p => p.anio === anio && p.mes === mes);
    renderizarSelectorPeriodo();
    cerrarModalNuevoMes();
    await recargarPaginaActual();
  }
}

// Iniciar cuando el DOM este listo
document.addEventListener('DOMContentLoaded', inicializarApp);
