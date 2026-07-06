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

    // Setear el email global ANTES de inyectar el sidebar, asi el link
    // "Usuarios" se incluye solo para el admin.
    window.SB_USER_EMAIL = session.user.email || '';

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

    // Botones "Nuevo Gasto/Ingreso" en la pestaña Movimientos
    const btnGastoMov = document.getElementById('btn-nuevo-gasto-mov');
    if (btnGastoMov) btnGastoMov.addEventListener('click', () => abrirModalGasto());
    const btnIngresoMov = document.getElementById('btn-nuevo-ingreso-mov');
    if (btnIngresoMov) btnIngresoMov.addEventListener('click', () => abrirModalIngreso());
    // Botón "Ver movimientos" del dashboard
    const btnVerMov = document.getElementById('btn-ver-movimientos');
    if (btnVerMov) btnVerMov.addEventListener('click', () => navegarA('movimientos'));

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
  } else if (pagina === 'movimientos') {
    cargarMovimientos();
  } else if (pagina === 'tarjetas') {
    cargarPaginaTarjetas();
  }
}

// Recargar la pagina activa (util despues de guardar datos)
async function recargarPaginaActual() {
  if (paginaActual === 'dashboard') {
    await cargarDashboard();
  } else if (paginaActual === 'movimientos') {
    await cargarMovimientos();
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
  const dashHeader = document.getElementById('dash-header');
  const kpis = document.getElementById('dash-kpis');
  const chartsHero = document.getElementById('dash-charts-hero');
  const chartsSec = document.getElementById('dash-charts-secondary');

  if (!periodoActual) {
    if (emptyMsg) emptyMsg.style.display = 'flex';
    if (dashHeader) dashHeader.style.display = 'none';
    if (kpis) kpis.style.display = 'none';
    if (chartsHero) chartsHero.style.display = 'none';
    if (chartsSec) chartsSec.style.display = 'none';
    return;
  }

  if (emptyMsg) emptyMsg.style.display = 'none';
  if (dashHeader) dashHeader.style.display = '';
  if (kpis) kpis.style.display = '';
  if (chartsHero) chartsHero.style.display = '';
  if (chartsSec) chartsSec.style.display = '';

  const { anio, mes } = periodoActual;

  // Cargar datos del mes actual + históricos (12 meses) en paralelo.
  // Los históricos alimentan los sparklines, deltas y el área trend.
  const historicosPromise = (window.DatosGraficos)
    ? window.DatosGraficos.cargarDatosHistoricos(12).catch(err => {
        console.error('Error cargando históricos (dashboard):', err);
        return [];
      })
    : Promise.resolve([]);

  const [gastos, ingresos, balanceData] = await Promise.all([
    obtenerGastosMes(anio, mes),
    obtenerIngresosMes(anio, mes),
    db.rpc('balance_mensual', {
      p_user_id: CONFIG.USER_ID,
      p_anio: anio,
      p_mes: mes,
    }),
    historicosPromise,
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

  const totalIngresos = Number(balance.total_ingresos) || 0;
  const totalGastos = Number(balance.total_gastos) || 0;
  const totalBalance = Number(balance.balance) || 0;

  // Header dinámico del dashboard
  const titleEl = document.getElementById('dash-header-title');
  const subEl = document.getElementById('dash-header-sub');
  if (titleEl) titleEl.textContent = `${nombreMes(mes)} ${anio}`;
  if (subEl) {
    const tasa = totalIngresos > 0 ? (totalBalance / totalIngresos) * 100 : null;
    subEl.textContent = tasa != null
      ? `Tasa de ahorro del mes: ${tasa.toFixed(1)}%`
      : 'Sin ingresos registrados este mes';
  }

  // KPIs con sparklines + deltas vs mes anterior.
  // La serie mensual (12 meses) alimenta sparklines y comparativa.
  // IMPORTANTE: los deltas deben comparar el período SELECCIONADO vs su mes
  // anterior, no el último de la serie vs el penúltimo. La serie está ordenada
  // cronológicamente, así que buscamos el índice del período actual y usamos
  // el elemento inmediatamente anterior como referencia.
  const serie = (window.DatosGraficos) ? window.DatosGraficos.obtenerSerieMensual(12) : [];
  const idxActual = serie.findIndex(s => s.anio === anio && s.mes === mes);
  const actualSerie = idxActual >= 0 ? serie[idxActual] : null;
  const anteriorSerie = idxActual > 0 ? serie[idxActual - 1] : null;

  // Sparklines: últimos 7 puntos de la serie (o lo que haya).
  const sparkData = (key) => serie.slice(-7).map(s => Number(s[key]) || 0);

  actualizarKPI('kpi-ingresos', totalIngresos, sparkData('ingresos'), CHART_PALETTE.green, 'ingresos', actualSerie, anteriorSerie);
  actualizarKPI('kpi-gastos', totalGastos, sparkData('gastos'), CHART_PALETTE.red, 'gastos', actualSerie, anteriorSerie);
  actualizarKPI('kpi-balance', totalBalance, sparkData('balance'), CHART_PALETTE.blue, 'balance', actualSerie, anteriorSerie);

  // Update sidebar balance card with the period's balance
  if (typeof actualizarSidebarBalance === 'function') {
    actualizarSidebarBalance({
      totalIngresos,
      totalGastos,
      etiquetaPeriodo: `Balance · ${nombreMes(mes)} ${anio}`,
    });
  }

  // Guardar en cache y renderizar respetando los filtros activos.
  gastosMesCache = gastos;
  ingresosMesCache = ingresos;
  poblarFiltrosGastos(gastos);
  poblarFiltrosIngresos(ingresos);
  aplicarFiltrosGastos();
  aplicarFiltrosIngresos();

  // Renderizar gráficos del dashboard (SVG builders)
  renderizarGraficos({ gastos, ingresos: totalIngresos, balance: totalBalance });
}

// Pinta un KPI: value, delta vs mes anterior, sparkline.
// `tipo`: 'ingresos' | 'gastos' | 'balance' — determina la semántica del delta
// (para gastos, bajar = verde; para ingresos/balance, subir = verde).
function actualizarKPI(id, valor, serie, color, tipo, actual, anterior) {
  const el = document.getElementById(id);
  if (!el) return;
  const valueEl = el.querySelector('.kpi-value');
  if (valueEl) valueEl.textContent = formatearMoneda(valor);

  const deltaEl = el.querySelector('.kpi-delta');
  if (deltaEl) {
    let html = '';
    if (actual && anterior && anterior[tipo] != null) {
      const cur = Number(actual[tipo]) || 0;
      const prev = Number(anterior[tipo]) || 0;
      if (prev > 0) {
        const pct = ((cur - prev) / prev) * 100;
        const signo = pct >= 0 ? '+' : '';
        // CSS: .up = verde (positivo), .down = rojo (negativo).
        // Para gastos, bajar (pct < 0) es positivo → verde (up).
        // Para ingresos/balance, subir (pct > 0) es positivo → verde (up).
        let dirClass = '';
        let arrow = '';
        const esPositivo = tipo === 'gastos' ? pct <= 0 : pct >= 0;
        dirClass = esPositivo ? 'up' : 'down';
        const flechaAbajo = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="6 9 12 15 18 9"/></svg>';
        const flechaArriba = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="18 15 12 9 6 15"/></svg>';
        arrow = pct >= 0 ? flechaArriba : flechaAbajo;
        html = `<span class="${dirClass}">${arrow} ${signo}${pct.toFixed(1)}% <span class="muted">vs mes anterior</span></span>`;
      } else if (cur > 0) {
        html = `<span class="up"><span class="muted">Nuevo este mes</span></span>`;
      }
    } else {
      html = `<span class="muted">Sin mes anterior</span>`;
    }
    deltaEl.innerHTML = html;
  }

  // Sparkline
  const sparkEl = el.querySelector('.kpi-spark-full');
  if (sparkEl && window.PChart && Array.isArray(serie) && serie.length >= 2) {
    sparkEl.innerHTML = window.PChart.spark(serie, color);
  } else if (sparkEl) {
    sparkEl.innerHTML = '';
  }
}

// ==================== MOVIMIENTOS ====================
// La página de movimientos reutiliza los mismos caches y filtros que el dashboard.
// Solo necesita repintar las tablas (los datos ya están cargados en cargarDashboard).
async function cargarMovimientos() {
  if (!periodoActual) return;
  // Si no hay cache (p. ej. entrada directa a movimientos sin pasar por dashboard),
  // cargar los datos del mes.
  if (!gastosMesCache.length && !ingresosMesCache.length) {
    const { anio, mes } = periodoActual;
    const [gastos, ingresos] = await Promise.all([
      obtenerGastosMes(anio, mes),
      obtenerIngresosMes(anio, mes),
    ]);
    gastosMesCache = gastos;
    ingresosMesCache = ingresos;
    poblarFiltrosGastos(gastos);
    poblarFiltrosIngresos(ingresos);
  }
  aplicarFiltrosGastos();
  aplicarFiltrosIngresos();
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
