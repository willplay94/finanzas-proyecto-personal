let paginaActual = 'dashboard';

async function inicializarApp() {
  try {
    // Guard de sesion: redirigir a login si no hay sesion activa
    const { data: { session } } = await db.auth.getSession();
    if (!session) {
      window.location.href = 'login.html';
      return;
    }
    CONFIG.USER_ID = session.user.id;
    document.getElementById('user-email').textContent = session.user.email;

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

    // ---- Navegación ----
    document.querySelectorAll('.nav-tab').forEach(tab => {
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

    // Actualizar info de periodo al cambiar fecha o tarjeta
    document.getElementById('gasto-fecha').addEventListener('change', actualizarInfoPeriodoGasto);
    document.getElementById('gasto-tarjeta').addEventListener('change', actualizarInfoPeriodoGasto);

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
    document.getElementById('filtro-ingreso-categoria').addEventListener('change', aplicarFiltrosIngresos);
    document.getElementById('filtro-ingreso-tipo').addEventListener('change', aplicarFiltrosIngresos);
    document.getElementById('filtro-ingreso-recibido').addEventListener('change', aplicarFiltrosIngresos);

    // ---- Filtros tarjetas ----
    document.getElementById('filtro-tarjeta-categoria').addEventListener('change', aplicarFiltrosTarjetas);
    document.getElementById('filtro-tarjeta-tipo').addEventListener('change', aplicarFiltrosTarjetas);
    document.getElementById('filtro-tarjeta-nombre').addEventListener('change', aplicarFiltrosTarjetas);
    document.getElementById('filtro-tarjeta-pagado').addEventListener('change', aplicarFiltrosTarjetas);

    // ---- Filtros config fijos ----
    document.getElementById('filtro-fijos-gasto-categoria').addEventListener('change', aplicarFiltrosFijosGastos);
    document.getElementById('filtro-fijos-ingreso-categoria').addEventListener('change', aplicarFiltrosFijosIngresos);

    // ---- Eventos pagina fijos (modales config) ----
    document.getElementById('btn-nuevo-gasto-fijo').addEventListener('click', () => abrirModalGastoFijo());
    document.getElementById('form-gasto-fijo').addEventListener('submit', guardarGastoFijo);
    document.getElementById('btn-cerrar-modal-gasto-fijo').addEventListener('click', cerrarModalGastoFijo);
    document.getElementById('btn-cancelar-gasto-fijo').addEventListener('click', cerrarModalGastoFijo);

    document.getElementById('btn-nuevo-ingreso-fijo').addEventListener('click', () => abrirModalIngresoFijo());
    document.getElementById('form-ingreso-fijo').addEventListener('submit', guardarIngresoFijo);
    document.getElementById('btn-cerrar-modal-ingreso-fijo').addEventListener('click', cerrarModalIngresoFijo);
    document.getElementById('btn-cancelar-ingreso-fijo').addEventListener('click', cerrarModalIngresoFijo);

    // ---- Nuevo mes ----
    document.getElementById('btn-nuevo-mes').addEventListener('click', abrirModalNuevoMes);
    document.getElementById('form-nuevo-mes').addEventListener('submit', guardarNuevoMes);
    document.getElementById('btn-cerrar-modal-nuevo-mes').addEventListener('click', cerrarModalNuevoMes);
    document.getElementById('btn-cancelar-nuevo-mes').addEventListener('click', cerrarModalNuevoMes);

    // ---- Cerrar sesion ----
    document.getElementById('btn-cerrar-sesion').addEventListener('click', async () => {
      await db.auth.signOut();
      window.location.href = 'login.html';
    });

    // ---- Eliminar mes ----
    document.getElementById('btn-eliminar-mes').addEventListener('click', abrirModalEliminarMes);
    document.getElementById('btn-confirmar-eliminar-mes').addEventListener('click', confirmarEliminarMes);
    document.getElementById('btn-cerrar-modal-eliminar-mes').addEventListener('click', cerrarModalEliminarMes);
    document.getElementById('btn-cancelar-eliminar-mes').addEventListener('click', cerrarModalEliminarMes);

    // Cerrar modales con click fuera
    document.querySelectorAll('.modal-overlay').forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          modal.classList.remove('active');
        }
      });
    });

  } catch (err) {
    console.error('Error inicializando app:', err);
    mostrarToast('Error al cargar la aplicacion', 'error');
  }
}

// ==================== NAVEGACIÓN ====================

function navegarA(pagina) {
  paginaActual = pagina;

  // Actualizar tabs
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.page === pagina);
  });

  // Mostrar/ocultar paginas
  document.querySelectorAll('.page-content').forEach(page => {
    page.classList.remove('active');
  });
  document.getElementById(`page-${pagina}`).classList.add('active');

  // Cargar contenido de la pagina
  if (pagina === 'dashboard') {
    cargarDashboard();
  } else if (pagina === 'tarjetas') {
    cargarPaginaTarjetas();
  } else if (pagina === 'fijos') {
    cargarPaginaFijos();
  }
}

// Recargar la página activa (útil después de guardar datos)
async function recargarPaginaActual() {
  if (paginaActual === 'dashboard') {
    await cargarDashboard();
  } else if (paginaActual === 'tarjetas') {
    await cargarPaginaTarjetas();
  } else if (paginaActual === 'fijos') {
    await cargarPaginaFijos();
  }
}

// ==================== DASHBOARD ====================

async function cargarDashboard() {
  if (!periodoActual) {
    document.getElementById('page-dashboard').innerHTML =
      '<p class="empty-msg">No hay periodos registrados. Crea un nuevo mes con el boton "+ Nuevo Mes".</p>';
    return;
  }

  const { anio, mes } = periodoActual;
  document.getElementById('periodo-titulo').textContent =
    `${nombreMes(mes)} ${anio}`;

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

  // Actualizar cards
  actualizarCard('card-ingresos', balance.total_ingresos);
  actualizarCard('card-gastos-sin-tarjeta', balance.total_gastos_sin_tarjeta);
  actualizarCard('card-gastos-tarjeta', balance.total_gastos_tarjeta);
  actualizarCard('card-total-gastos', balance.total_gastos);
  actualizarCardBalance('card-balance', balance.balance);

  // Guardar en cache y renderizar con filtros
  gastosMesCache = gastos;
  ingresosMesCache = ingresos;
  poblarFiltrosGastos(gastos);
  poblarFiltrosIngresos(ingresos);
  renderizarTablaGastosUnificada(gastos, 'gastos-list');
  renderizarTablaIngresos(ingresos);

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

// ==================== NUEVO MES (BUG-010) ====================

function abrirModalNuevoMes() {
  const modal = document.getElementById('modal-nuevo-mes');
  const form = document.getElementById('form-nuevo-mes');
  form.reset();

  // Pre-llenar con el mes siguiente al actual
  const hoy = new Date();
  let mesSugerido = hoy.getMonth() + 2; // getMonth() es 0-based, +1 para actual, +1 para siguiente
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
    mostrarToast('Completa mes y año', 'error');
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
    // Seleccionar el nuevo periodo
    periodoActual = periodosCache.find(p => p.anio === anio && p.mes === mes);
    renderizarSelectorPeriodo();
    cerrarModalNuevoMes();
    await recargarPaginaActual();
  }
}

// Iniciar cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', inicializarApp);
