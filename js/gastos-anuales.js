// ==================== PAGINA: GASTOS ANUALES ====================

const CATEGORIA_GASTO_ANUAL = 'Gasto anual';

let ganualesCache = [];
let planesCache = {}; // { [gastoAnualId]: [ {mes_periodo, anio_periodo, monto} ] }
let gastosVinculadosCache = {}; // { [gastoAnualId]: [ {id, recaudado_pagado, monto, mes_periodo, anio_periodo} ] }

async function inicializarGastosAnuales() {
  await asegurarCategoriaAnual();
  document.getElementById('btn-nuevo-ganual').addEventListener('click', () => abrirModalGanual());
  document.getElementById('btn-cerrar-ganual').addEventListener('click', cerrarModalGanual);
  document.getElementById('btn-cancelar-ganual').addEventListener('click', cerrarModalGanual);
  document.getElementById('form-ganual').addEventListener('submit', guardarGanual);
  document.getElementById('btn-agregar-cuota-ganual').addEventListener('click', () => agregarFilaCuota());
  document.getElementById('btn-distribuir-ganual').addEventListener('click', distribuirAutomatico);
  document.getElementById('ganual-monto').addEventListener('input', recalcularPlanTotales);

  await cargarGastosAnuales();
}

async function asegurarCategoriaAnual() {
  const { data: existente } = await db
    .from('categorias_gasto')
    .select('id')
    .eq('user_id', CONFIG.USER_ID)
    .ilike('nombre', CATEGORIA_GASTO_ANUAL)
    .maybeSingle();

  if (existente) return;

  const { error } = await db.from('categorias_gasto').insert({
    user_id: CONFIG.USER_ID,
    nombre: CATEGORIA_GASTO_ANUAL,
    color: '#0EA5E9',
    icono: '📆',
    activa: true,
  });
  if (error) console.error('Error creando categoria Gasto anual:', error);
}

async function cargarGastosAnuales() {
  const { data: ganuales, error } = await db
    .from('gastos_anuales')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error cargando gastos anuales:', error);
    mostrarToast('Error al cargar gastos anuales', 'error');
    return;
  }

  ganualesCache = ganuales || [];
  planesCache = {};
  gastosVinculadosCache = {};

  if (ganualesCache.length === 0) {
    renderizarListaGanuales();
    renderizarResumenGanuales();
    return;
  }

  const ids = ganualesCache.map(g => g.id);

  const [{ data: planes }, { data: vinculados }] = await Promise.all([
    db.from('gastos_anuales_plan').select('*').in('gasto_anual_id', ids).order('anio_periodo').order('mes_periodo'),
    db.from('gastos').select('id, gasto_anual_id, recaudado_pagado, monto, mes_periodo, anio_periodo').in('gasto_anual_id', ids),
  ]);

  (planes || []).forEach(p => {
    if (!planesCache[p.gasto_anual_id]) planesCache[p.gasto_anual_id] = [];
    planesCache[p.gasto_anual_id].push(p);
  });

  (vinculados || []).forEach(v => {
    if (!gastosVinculadosCache[v.gasto_anual_id]) gastosVinculadosCache[v.gasto_anual_id] = [];
    gastosVinculadosCache[v.gasto_anual_id].push(v);
  });

  renderizarListaGanuales();
  renderizarResumenGanuales();
}

function renderizarListaGanuales() {
  const container = document.getElementById('ganuales-list');
  if (!ganualesCache.length) {
    container.innerHTML = '<p class="empty-msg">Aún no tienes gastos anuales. Crea el primero con el botón de arriba.</p>';
    return;
  }

  const cards = ganualesCache.map(g => {
    const plan = planesCache[g.id] || [];
    const vinculados = gastosVinculadosCache[g.id] || [];
    const pagadas = vinculados.filter(v => v.recaudado_pagado).length;
    const totalCuotas = plan.length;
    const sumaPlan = plan.reduce((s, p) => s + Number(p.monto || 0), 0);
    const pagado = vinculados.filter(v => v.recaudado_pagado).reduce((s, v) => s + Number(v.monto || 0), 0);
    const pendiente = Math.max(Number(g.monto_total) - pagado, 0);
    const porcentaje = g.monto_total > 0 ? Math.min((pagado / Number(g.monto_total)) * 100, 100) : 0;

    const planFilas = plan.map(p => `
      <tr>
        <td>${nombreMes(p.mes_periodo)} ${p.anio_periodo}</td>
        <td class="monto">${formatearMoneda(p.monto)}</td>
      </tr>`).join('');

    return `
      <article class="ganual-card" data-id="${g.id}">
        <header class="ganual-card-header">
          <div class="ganual-card-title">
            <h4>${escaparHTML(g.nombre)}</h4>
            ${g.fecha_vencimiento ? `<span class="ganual-card-venc">Vence: ${formatearFecha(g.fecha_vencimiento)}</span>` : ''}
          </div>
          <div class="ganual-card-actions">
            <button class="btn-icon btn-editar-ganual" data-id="${g.id}" title="Editar">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn-icon btn-eliminar-ganual" data-id="${g.id}" title="Eliminar">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </header>

        <div class="progreso-bar">
          <div class="progreso-fill" style="width: ${porcentaje.toFixed(1)}%"></div>
        </div>
        <div class="progreso-meta">
          <span>${pagadas} de ${totalCuotas} cuotas pagadas (${porcentaje.toFixed(0)}%)</span>
        </div>

        <div class="ganual-card-montos">
          <div><span class="label">Monto total</span><span class="valor">${formatearMoneda(g.monto_total)}</span></div>
          <div><span class="label">Pagado</span><span class="valor ingreso">${formatearMoneda(pagado)}</span></div>
          <div><span class="label">Pendiente</span><span class="valor gasto">${formatearMoneda(pendiente)}</span></div>
          <div><span class="label">Cuotas plan</span><span class="valor">${totalCuotas}</span></div>
        </div>

        ${g.notas ? `<p class="ganual-card-notas">${escaparHTML(g.notas)}</p>` : ''}

        <details class="ganual-plan-details">
          <summary>Ver plan de pago (${totalCuotas} cuota${totalCuotas !== 1 ? 's' : ''})</summary>
          ${totalCuotas ? `
            <table class="data-table data-table-compact">
              <thead><tr><th>Mes</th><th>Monto</th></tr></thead>
              <tbody>${planFilas}</tbody>
              <tfoot><tr class="data-table-total"><td>Total plan</td><td class="monto">${formatearMoneda(sumaPlan)}</td></tr></tfoot>
            </table>` : '<p class="empty-msg">Sin plan configurado.</p>'}
        </details>
      </article>`;
  }).join('');

  container.innerHTML = `<div class="ganuales-grid">${cards}</div>`;

  container.querySelectorAll('.btn-editar-ganual').forEach(btn => {
    btn.addEventListener('click', () => abrirModalGanual(btn.dataset.id));
  });
  container.querySelectorAll('.btn-eliminar-ganual').forEach(btn => {
    btn.addEventListener('click', () => eliminarGanualFlow(btn.dataset.id));
  });
}

function renderizarResumenGanuales() {
  const totalMonto = ganualesCache.reduce((s, g) => s + Number(g.monto_total || 0), 0);
  const totalPagado = Object.values(gastosVinculadosCache).flat()
    .filter(v => v.recaudado_pagado)
    .reduce((s, v) => s + Number(v.monto || 0), 0);
  const pendiente = Math.max(totalMonto - totalPagado, 0);

  document.getElementById('resumen-ganuales-count').textContent = ganualesCache.length;
  document.getElementById('resumen-ganuales-total').textContent = `Total: ${formatearMoneda(totalMonto)}`;
  document.getElementById('resumen-ganuales-pagado').textContent = formatearMoneda(totalPagado);
  document.getElementById('resumen-ganuales-pendiente').textContent = formatearMoneda(pendiente);
}

// ---- Modal ----

async function abrirModalGanual(id = null) {
  const form = document.getElementById('form-ganual');
  const titulo = document.getElementById('modal-ganual-titulo');
  form.reset();
  form.elements['ganual-id'].value = '';

  const hoy = new Date();
  document.getElementById('plan-mes-inicio').value = hoy.getMonth() + 1;
  document.getElementById('plan-anio-inicio').value = hoy.getFullYear();
  document.getElementById('plan-num-cuotas').value = 3;
  document.getElementById('plan-cuotas-list').innerHTML = '';

  if (id) {
    titulo.textContent = 'Editar gasto anual';
    const g = ganualesCache.find(x => x.id === id);
    if (g) {
      form.elements['ganual-id'].value = g.id;
      form.elements['ganual-nombre'].value = g.nombre || '';
      form.elements['ganual-monto'].value = g.monto_total || 0;
      form.elements['ganual-fecha'].value = g.fecha_vencimiento || '';
      form.elements['ganual-notas'].value = g.notas || '';
    }
    const plan = planesCache[id] || [];
    plan.forEach(p => agregarFilaCuota(p.mes_periodo, p.anio_periodo, p.monto));
  } else {
    titulo.textContent = 'Nuevo gasto anual';
  }

  recalcularPlanTotales();
  document.getElementById('modal-ganual').classList.add('active');
}

function cerrarModalGanual() {
  document.getElementById('modal-ganual').classList.remove('active');
}

function agregarFilaCuota(mes = null, anio = null, monto = 0) {
  const container = document.getElementById('plan-cuotas-list');
  const hoy = new Date();
  const mesVal = mes ?? hoy.getMonth() + 1;
  const anioVal = anio ?? hoy.getFullYear();

  const fila = document.createElement('div');
  fila.className = 'plan-cuota-fila';
  fila.innerHTML = `
    <select class="plan-cuota-mes">
      ${[1,2,3,4,5,6,7,8,9,10,11,12].map(m => `<option value="${m}" ${m===mesVal?'selected':''}>${nombreMes(m)}</option>`).join('')}
    </select>
    <input type="number" class="plan-cuota-anio" min="2020" max="2100" value="${anioVal}">
    <input type="number" class="plan-cuota-monto" min="0" step="1" value="${Number(monto) || 0}">
    <button type="button" class="btn-icon btn-quitar-cuota" title="Quitar">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>`;
  container.appendChild(fila);

  fila.querySelector('.plan-cuota-monto').addEventListener('input', recalcularPlanTotales);
  fila.querySelector('.btn-quitar-cuota').addEventListener('click', () => {
    fila.remove();
    recalcularPlanTotales();
  });
}

function distribuirAutomatico() {
  const total = Number(document.getElementById('ganual-monto').value) || 0;
  const num = Math.max(1, parseInt(document.getElementById('plan-num-cuotas').value) || 1);
  const mesInicio = parseInt(document.getElementById('plan-mes-inicio').value);
  const anioInicio = parseInt(document.getElementById('plan-anio-inicio').value);

  if (total <= 0) {
    mostrarToast('Ingresa primero el monto total', 'error');
    return;
  }

  document.getElementById('plan-cuotas-list').innerHTML = '';
  const montoPorCuota = Math.floor(total / num);
  const resto = total - montoPorCuota * num;

  for (let i = 0; i < num; i++) {
    const monto = i === num - 1 ? montoPorCuota + resto : montoPorCuota;
    const offset = mesInicio - 1 + i;
    const anio = anioInicio + Math.floor(offset / 12);
    const mes = (offset % 12) + 1;
    agregarFilaCuota(mes, anio, monto);
  }
  recalcularPlanTotales();
}

function leerPlanDelForm() {
  const filas = document.querySelectorAll('.plan-cuota-fila');
  return Array.from(filas).map(f => ({
    mes_periodo: parseInt(f.querySelector('.plan-cuota-mes').value),
    anio_periodo: parseInt(f.querySelector('.plan-cuota-anio').value),
    monto: Number(f.querySelector('.plan-cuota-monto').value) || 0,
  }));
}

function recalcularPlanTotales() {
  const plan = leerPlanDelForm();
  const suma = plan.reduce((s, p) => s + p.monto, 0);
  const total = Number(document.getElementById('ganual-monto').value) || 0;
  const diff = total - suma;

  document.getElementById('plan-suma').textContent = formatearMoneda(suma);
  const el = document.getElementById('plan-diff');
  if (total === 0) {
    el.textContent = '';
    el.className = 'plan-diff';
  } else if (Math.abs(diff) < 1) {
    el.textContent = '✓ Coincide con el monto total';
    el.className = 'plan-diff ok';
  } else if (diff > 0) {
    el.textContent = `Falta ${formatearMoneda(diff)} por asignar`;
    el.className = 'plan-diff warn';
  } else {
    el.textContent = `Excede por ${formatearMoneda(-diff)}`;
    el.className = 'plan-diff err';
  }
}

// ---- Guardar ----

async function guardarGanual(e) {
  e.preventDefault();
  const form = e.target;
  const id = form.elements['ganual-id'].value;
  const nombre = form.elements['ganual-nombre'].value.trim();
  const monto_total = Number(form.elements['ganual-monto'].value) || 0;
  const fecha_vencimiento = form.elements['ganual-fecha'].value || null;
  const notas = form.elements['ganual-notas'].value.trim() || null;
  const plan = leerPlanDelForm();

  if (!nombre || monto_total <= 0) {
    mostrarToast('Completa nombre y monto total', 'error');
    return;
  }
  if (plan.length === 0) {
    mostrarToast('Agrega al menos una cuota al plan', 'error');
    return;
  }
  const sumaPlan = plan.reduce((s, p) => s + p.monto, 0);
  if (Math.abs(sumaPlan - monto_total) >= 1) {
    mostrarToast(`La suma del plan (${formatearMoneda(sumaPlan)}) no coincide con el monto total`, 'error');
    return;
  }

  if (id) {
    const existentesVinculados = gastosVinculadosCache[id] || [];
    if (existentesVinculados.length > 0) {
      const ok = confirm('Editar el plan eliminará los gastos fijos generados y los regenerará. ¿Continuar?');
      if (!ok) return;
    }

    const { error: errUpd } = await db.from('gastos_anuales').update({
      nombre, monto_total, fecha_vencimiento, notas, updated_at: new Date().toISOString(),
    }).eq('id', id);
    if (errUpd) { console.error(errUpd); mostrarToast('Error al guardar', 'error'); return; }

    await regenerarPlanYGastos(id, plan, nombre);
  } else {
    const { data, error } = await db.from('gastos_anuales').insert({
      user_id: CONFIG.USER_ID, nombre, monto_total, fecha_vencimiento, notas,
    }).select().single();
    if (error || !data) { console.error(error); mostrarToast('Error al crear', 'error'); return; }

    await regenerarPlanYGastos(data.id, plan, nombre);
  }

  cerrarModalGanual();
  mostrarToast('Gasto anual guardado');
  await cargarGastosAnuales();
}

async function regenerarPlanYGastos(gastoAnualId, plan, nombre) {
  // Eliminar plan y gastos vinculados previos (CASCADE maneja gastos por FK)
  await db.from('gastos_anuales_plan').delete().eq('gasto_anual_id', gastoAnualId);
  await db.from('gastos').delete().eq('gasto_anual_id', gastoAnualId);

  // Insertar filas del plan
  const filasPlan = plan.map(p => ({
    gasto_anual_id: gastoAnualId,
    mes_periodo: p.mes_periodo,
    anio_periodo: p.anio_periodo,
    monto: p.monto,
  }));
  const { error: errPlan } = await db.from('gastos_anuales_plan').insert(filasPlan);
  if (errPlan) { console.error('Error insertando plan:', errPlan); mostrarToast('Error al guardar plan', 'error'); return; }

  // Solo materializar gastos para periodos que YA existen. Los demás quedan pendientes
  // (solo en gastos_anuales_plan) y se materializarán cuando el usuario cree ese mes.
  const { data: periodosExistentes } = await db.from('periodos')
    .select('anio, mes')
    .eq('user_id', CONFIG.USER_ID);
  const setPeriodos = new Set((periodosExistentes || []).map(p => `${p.anio}-${p.mes}`));

  for (const p of plan) {
    if (!setPeriodos.has(`${p.anio_periodo}-${p.mes_periodo}`)) continue;
    const fecha = `${p.anio_periodo}-${String(p.mes_periodo).padStart(2, '0')}-01`;
    const { error: errGasto } = await db.from('gastos').insert({
      user_id: CONFIG.USER_ID,
      nombre,
      monto: p.monto,
      tipo_de_gasto: CATEGORIA_GASTO_ANUAL,
      gasto_fijo_variable: 'Fijo',
      prioridad: 'Media',
      recaudado_pagado: false,
      fecha_gasto: fecha,
      mes_periodo: p.mes_periodo,
      anio_periodo: p.anio_periodo,
      gasto_anual_id: gastoAnualId,
    });
    if (errGasto) console.error('Error creando gasto vinculado:', errGasto);
  }
}

async function eliminarGanualFlow(id) {
  const g = ganualesCache.find(x => x.id === id);
  if (!g) return;
  if (!confirm(`Eliminar "${g.nombre}"? Se borrarán también los gastos fijos generados por su plan.`)) return;

  // FK ON DELETE CASCADE borra gastos_anuales_plan y los gastos vinculados
  const { error } = await db.from('gastos_anuales').delete().eq('id', id);
  if (error) { console.error(error); mostrarToast('Error al eliminar', 'error'); return; }
  mostrarToast('Gasto anual eliminado');
  await cargarGastosAnuales();
}
