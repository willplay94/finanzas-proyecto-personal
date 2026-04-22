let periodosCache = [];
let periodoActual = null;

async function cargarPeriodos() {
  const { data, error } = await db
    .from('periodos')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .order('anio', { ascending: false })
    .order('mes', { ascending: false });

  if (error) {
    console.error('Error cargando períodos:', error);
    return [];
  }

  periodosCache = data;
  return data;
}

async function asegurarPeriodoExiste(anio, mes) {
  const existe = periodosCache.some(p => p.anio === anio && p.mes === mes);
  if (existe) return true;

  // Crear el periodo
  const { error: errorPeriodo } = await db
    .from('periodos')
    .insert({ user_id: CONFIG.USER_ID, anio, mes });

  if (errorPeriodo) {
    console.error('Error creando periodo:', errorPeriodo);
    mostrarToast('Error al crear periodo', 'error');
    return false;
  }

  // Duplicar fijos configurados al nuevo mes
  await duplicarFijosAlNuevoMes(anio, mes);

  await cargarPeriodos();
  renderizarSelectorPeriodo();
  mostrarToast(`Nuevo mes iniciado: ${nombreMes(mes)} ${anio}`);
  return true;
}

async function duplicarFijosAlNuevoMes(anio, mes) {
  const fechaNueva = `${anio}-${String(mes).padStart(2, '0')}-01`;

  // Obtener gastos fijos desde tabla de configuracion
  const { data: gastosFijos, error: errGastos } = await db
    .from('config_gastos_fijos')
    .select('*')
    .eq('user_id', CONFIG.USER_ID);

  if (errGastos) {
    console.error('Error obteniendo config gastos fijos:', errGastos);
  } else if (gastosFijos && gastosFijos.length > 0) {
    // Idempotencia: obtener los gastos ya existentes en este mes para no duplicarlos
    const { data: gastosYaEnMes } = await db
      .from('gastos')
      .select('nombre')
      .eq('user_id', CONFIG.USER_ID)
      .eq('anio_periodo', anio)
      .eq('mes_periodo', mes);
    const nombresEnMes = new Set((gastosYaEnMes || []).map(g => g.nombre));

    const registrosADuplicar = [];
    const registrosAActualizar = [];
    const registrosAEliminar = [];

    for (const g of gastosFijos) {
      if (nombresEnMes.has(g.nombre)) {
        console.log(`Skip duplicado (ya existe en ${mes}/${anio}): ${g.nombre}`);
        continue;
      }

      const cuota = parsearCuotas(g.cuotas);

      if (cuota && cuota.actual >= cuota.total) {
        // Cuota completada: no duplicar y eliminar de config
        registrosAEliminar.push(g.id);
        console.log(`Cuota completada: ${g.nombre} (${g.cuotas}), eliminado de fijos`);
        continue;
      }

      const nuevaCuota = cuota ? `${cuota.actual + 1}/${cuota.total}` : g.cuotas;

      registrosADuplicar.push({
        user_id: CONFIG.USER_ID,
        nombre: g.nombre,
        monto: g.monto,
        tipo_de_gasto: g.tipo_de_gasto,
        gasto_fijo_variable: 'Fijo',
        gastos_con_tarjeta: g.gastos_con_tarjeta,
        cuotas: nuevaCuota,
        prioridad: g.prioridad,
        recaudado_pagado: false,
        fecha_gasto: fechaNueva,
        mes_periodo: mes,
        anio_periodo: anio,
      });

      if (cuota) {
        registrosAActualizar.push({ id: g.id, cuotas: nuevaCuota });
      }
    }

    // Insertar gastos duplicados
    if (registrosADuplicar.length) {
      const { error: errInsert } = await db.from('gastos').insert(registrosADuplicar);
      if (errInsert) {
        console.error('Error duplicando gastos fijos:', errInsert);
        mostrarToast('Error al duplicar gastos fijos', 'error');
      } else {
        console.log(`${registrosADuplicar.length} gastos fijos duplicados al nuevo mes`);
      }
    }

    // Actualizar cuotas en config_gastos_fijos
    for (const r of registrosAActualizar) {
      const { error: errUpdate } = await db
        .from('config_gastos_fijos')
        .update({ cuotas: r.cuotas, updated_at: new Date().toISOString() })
        .eq('id', r.id);
      if (errUpdate) {
        console.error('Error actualizando cuota en config:', errUpdate);
      }
    }

    // Eliminar gastos fijos con cuotas completadas
    for (const id of registrosAEliminar) {
      const { error: errDelete } = await db
        .from('config_gastos_fijos')
        .delete()
        .eq('id', id);
      if (errDelete) {
        console.error('Error eliminando gasto fijo completado:', errDelete);
      }
    }
  }

  // Obtener ingresos fijos desde tabla de configuracion
  const { data: ingresosFijos, error: errIngresos } = await db
    .from('config_ingresos_fijos')
    .select('*')
    .eq('user_id', CONFIG.USER_ID);

  if (errIngresos) {
    console.error('Error obteniendo config ingresos fijos:', errIngresos);
  } else if (ingresosFijos && ingresosFijos.length > 0) {
    const { data: ingresosYaEnMes } = await db
      .from('ingresos')
      .select('nombre')
      .eq('user_id', CONFIG.USER_ID)
      .eq('anio_periodo', anio)
      .eq('mes_periodo', mes);
    const nombresIngresosEnMes = new Set((ingresosYaEnMes || []).map(i => i.nombre));

    const nuevosIngresos = ingresosFijos.filter(i => !nombresIngresosEnMes.has(i.nombre)).map(i => ({
      user_id: CONFIG.USER_ID,
      nombre: i.nombre,
      monto: i.monto,
      tipo_de_ingreso: i.tipo_de_ingreso,
      ingreso_fijo_variable: 'Fijo',
      recaudado_pagado: false,
      fecha_ingreso: fechaNueva,
      mes_periodo: mes,
      anio_periodo: anio,
    }));

    if (nuevosIngresos.length > 0) {
      const { error: errInsert } = await db.from('ingresos').insert(nuevosIngresos);
      if (errInsert) {
        console.error('Error duplicando ingresos fijos:', errInsert);
        mostrarToast('Error al duplicar ingresos fijos', 'error');
      } else {
        console.log(`${nuevosIngresos.length} ingresos fijos duplicados al nuevo mes`);
      }
    }
  }

  // Materializar planes anuales pendientes para este mes recién creado
  await materializarPlanesPendientes(anio, mes);
}

async function materializarPlanesPendientes(anio, mes) {
  const { data: entradasPlan, error: errPlan } = await db
    .from('gastos_anuales_plan')
    .select('id, monto, gasto_anual_id, gastos_anuales!inner(id, nombre, user_id)')
    .eq('anio_periodo', anio)
    .eq('mes_periodo', mes)
    .eq('gastos_anuales.user_id', CONFIG.USER_ID);

  if (errPlan) {
    console.error('Error obteniendo planes anuales pendientes:', errPlan);
    return;
  }
  if (!entradasPlan || entradasPlan.length === 0) return;

  const ganualIds = entradasPlan.map(e => e.gasto_anual_id);
  const { data: existentes } = await db
    .from('gastos')
    .select('gasto_anual_id')
    .eq('user_id', CONFIG.USER_ID)
    .eq('anio_periodo', anio)
    .eq('mes_periodo', mes)
    .in('gasto_anual_id', ganualIds);

  const yaMaterializados = new Set((existentes || []).map(g => g.gasto_anual_id));
  const fecha = `${anio}-${String(mes).padStart(2, '0')}-01`;

  const nuevos = entradasPlan
    .filter(e => !yaMaterializados.has(e.gasto_anual_id))
    .map(e => ({
      user_id: CONFIG.USER_ID,
      nombre: e.gastos_anuales.nombre,
      monto: e.monto,
      tipo_de_gasto: 'Gasto anual',
      gasto_fijo_variable: 'Fijo',
      prioridad: 'Media',
      recaudado_pagado: false,
      fecha_gasto: fecha,
      mes_periodo: mes,
      anio_periodo: anio,
      gasto_anual_id: e.gasto_anual_id,
    }));

  if (nuevos.length === 0) return;

  const { error: errInsert } = await db.from('gastos').insert(nuevos);
  if (errInsert) {
    console.error('Error materializando planes anuales:', errInsert);
  } else {
    console.log(`${nuevos.length} gasto(s) anual(es) materializados en ${nombreMes(mes)} ${anio}`);
  }
}

function renderizarSelectorPeriodo() {
  const selector = document.getElementById('periodo-selector');
  selector.innerHTML = '';

  periodosCache.forEach(p => {
    const option = document.createElement('option');
    option.value = `${p.anio}-${p.mes}`;
    option.textContent = `${nombreMes(p.mes)} ${p.anio}`;
    if (periodoActual && p.anio === periodoActual.anio && p.mes === periodoActual.mes) {
      option.selected = true;
    }
    selector.appendChild(option);
  });

  selector.onchange = () => {
    const [anio, mes] = selector.value.split('-').map(Number);
    periodoActual = periodosCache.find(p => p.anio === anio && p.mes === mes);
    recargarPaginaActual();
  };
}

async function abrirModalEliminarMes() {
  if (!periodoActual) {
    mostrarToast('No hay periodo seleccionado', 'error');
    return;
  }

  const { anio, mes } = periodoActual;
  const nombre = `${nombreMes(mes)} ${anio}`;

  document.getElementById('eliminar-mes-warning').textContent =
    `¿Estas seguro de eliminar ${nombre}?`;

  // Contar gastos e ingresos del periodo
  const [gastosRes, ingresosRes] = await Promise.all([
    db.from('gastos').select('id', { count: 'exact', head: true })
      .eq('user_id', CONFIG.USER_ID)
      .eq('anio_periodo', anio)
      .eq('mes_periodo', mes),
    db.from('ingresos').select('id', { count: 'exact', head: true })
      .eq('user_id', CONFIG.USER_ID)
      .eq('anio_periodo', anio)
      .eq('mes_periodo', mes),
  ]);

  const totalGastos = gastosRes.count || 0;
  const totalIngresos = ingresosRes.count || 0;

  document.getElementById('eliminar-mes-resumen').innerHTML = `
    <div class="resumen-eliminacion">
      <strong>Se eliminaran:</strong><br>
      ${totalGastos} gasto${totalGastos !== 1 ? 's' : ''}<br>
      ${totalIngresos} ingreso${totalIngresos !== 1 ? 's' : ''}
    </div>`;

  document.getElementById('modal-eliminar-mes').classList.add('active');
}

function cerrarModalEliminarMes() {
  document.getElementById('modal-eliminar-mes').classList.remove('active');
}

async function confirmarEliminarMes() {
  if (!periodoActual) return;

  const { anio, mes } = periodoActual;
  const nombre = `${nombreMes(mes)} ${anio}`;

  // Revertir avance de cuotas en config_gastos_fijos antes de borrar los gastos
  await revertirCuotasDeMes(anio, mes);

  // Eliminar gastos del periodo
  const { error: errGastos } = await db
    .from('gastos')
    .delete()
    .eq('user_id', CONFIG.USER_ID)
    .eq('anio_periodo', anio)
    .eq('mes_periodo', mes);

  if (errGastos) {
    console.error('Error eliminando gastos:', errGastos);
    mostrarToast('Error al eliminar gastos del mes', 'error');
    return;
  }

  // Eliminar ingresos del periodo
  const { error: errIngresos } = await db
    .from('ingresos')
    .delete()
    .eq('user_id', CONFIG.USER_ID)
    .eq('anio_periodo', anio)
    .eq('mes_periodo', mes);

  if (errIngresos) {
    console.error('Error eliminando ingresos:', errIngresos);
    mostrarToast('Error al eliminar ingresos del mes', 'error');
    return;
  }

  // Eliminar el periodo
  const { error: errPeriodo } = await db
    .from('periodos')
    .delete()
    .eq('user_id', CONFIG.USER_ID)
    .eq('anio', anio)
    .eq('mes', mes);

  if (errPeriodo) {
    console.error('Error eliminando periodo:', errPeriodo);
    mostrarToast('Error al eliminar periodo', 'error');
    return;
  }

  cerrarModalEliminarMes();

  // Recargar periodos y seleccionar el mas reciente
  await cargarPeriodos();
  periodoActual = periodosCache.length > 0 ? periodosCache[0] : null;
  renderizarSelectorPeriodo();
  await recargarPaginaActual();

  mostrarToast(`${nombre} eliminado correctamente`);
}

// Revierte el avance de cuotas causado por haber duplicado al mes (anio, mes).
// Para cada gasto con cuotas del mes, deja config_gastos_fijos con la cuota
// máxima entre los gastos restantes del mismo nombre; si no queda ninguno,
// retrocede en 1 al valor previo. Re-crea el config si fue eliminado (cuota completada).
async function revertirCuotasDeMes(anio, mes) {
  const { data: gastosDelMes, error } = await db
    .from('gastos')
    .select('*')
    .eq('user_id', CONFIG.USER_ID)
    .eq('anio_periodo', anio)
    .eq('mes_periodo', mes)
    .not('cuotas', 'is', null);

  if (error) {
    console.error('Error obteniendo gastos del mes a eliminar:', error);
    return;
  }
  if (!gastosDelMes || gastosDelMes.length === 0) return;

  for (const g of gastosDelMes) {
    const cuotaGasto = parsearCuotas(g.cuotas);
    if (!cuotaGasto) continue;

    // Buscar otros gastos con el mismo nombre para determinar el max restante
    const { data: otros } = await db
      .from('gastos')
      .select('cuotas')
      .eq('user_id', CONFIG.USER_ID)
      .eq('nombre', g.nombre)
      .not('cuotas', 'is', null)
      .neq('id', g.id);

    let maxActual = 0;
    let hayOtros = false;
    (otros || []).forEach(o => {
      const c = parsearCuotas(o.cuotas);
      if (c && c.total === cuotaGasto.total) {
        hayOtros = true;
        if (c.actual > maxActual) maxActual = c.actual;
      }
    });

    const nuevoActual = hayOtros ? maxActual : Math.max(cuotaGasto.actual - 1, 0);
    const nuevasCuotas = `${nuevoActual}/${cuotaGasto.total}`;

    const { data: configExistente } = await db
      .from('config_gastos_fijos')
      .select('id')
      .eq('user_id', CONFIG.USER_ID)
      .eq('nombre', g.nombre)
      .maybeSingle();

    if (configExistente) {
      const { error: errUpd } = await db
        .from('config_gastos_fijos')
        .update({ cuotas: nuevasCuotas, updated_at: new Date().toISOString() })
        .eq('id', configExistente.id);
      if (errUpd) console.error('Error revirtiendo cuota en config:', errUpd);
    } else {
      // El config fue eliminado cuando la cuota se completó en un mes anterior.
      // Re-crearlo a partir del gasto para recuperar el ciclo.
      const { error: errIns } = await db.from('config_gastos_fijos').insert({
        user_id: CONFIG.USER_ID,
        nombre: g.nombre,
        monto: g.monto,
        tipo_de_gasto: g.tipo_de_gasto,
        gastos_con_tarjeta: g.gastos_con_tarjeta,
        cuotas: nuevasCuotas,
        prioridad: g.prioridad || 'Media',
      });
      if (errIns) console.error('Error re-creando config eliminado:', errIns);
    }
  }
}
