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
    const registrosADuplicar = [];
    const registrosAActualizar = [];
    const registrosAEliminar = [];

    for (const g of gastosFijos) {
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
    const nuevosIngresos = ingresosFijos.map(i => ({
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

    const { error: errInsert } = await db.from('ingresos').insert(nuevosIngresos);
    if (errInsert) {
      console.error('Error duplicando ingresos fijos:', errInsert);
      mostrarToast('Error al duplicar ingresos fijos', 'error');
    } else {
      console.log(`${nuevosIngresos.length} ingresos fijos duplicados al nuevo mes`);
    }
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
