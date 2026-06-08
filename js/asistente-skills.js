// ==================== HABILIDADES DEL ASISTENTE (registro estilo MCP) ====================
// Fuente única de verdad de las acciones que la IA puede invocar. Cada habilidad declara un
// esquema (JSON Schema) que se serializa como `tools` para Ollama, y su lógica de ejecución.
//
//   { description, tipo: 'lectura'|'escritura', schema, ejecutar() | preparar()+ejecutar() }
//
// - LECTURA  → se ejecuta automáticamente (no modifica nada): preparar() no aplica.
// - ESCRITURA→ preparar(args) valida y arma el resumen para la TARJETA DE CONFIRMACIÓN;
//              ejecutar(prep) realiza la escritura SOLO si el usuario confirma.
//
// Reusa reglas de negocio reales de la app:
//   · calcularPeriodo() — corte de tarjeta (utils.js, ya cargado en la página).
//   · RPC iniciar_nuevo_mes — crea período + duplica fijos (igual que el resto de la app).
//   · categoría "Gasto anual" + tablas gastos_anuales / gastos_anuales_plan.
// La página del asistente NO carga el stack del dashboard, por eso estas habilidades son
// autocontenidas (caches propias) en vez de importar gastos.js / ingresos.js / periodos.js.

const CATEGORIA_GASTO_ANUAL_SK = 'Gasto anual';

// ----- Caches propias -----
let _skCatGasto = [];
let _skCatIngreso = [];
let _skTarjetas = [];
let _skPeriodos = [];

async function cargarCachesHabilidades() {
  const uid = CONFIG.USER_ID;
  const cg = await db.from('categorias_gasto').select('nombre').eq('user_id', uid).eq('activa', true).order('nombre');
  _skCatGasto = (cg.data || []).map(c => c.nombre);
  const ci = await db.from('categorias_ingreso').select('nombre').eq('user_id', uid).order('nombre');
  _skCatIngreso = (ci.data || []).map(c => c.nombre);
  const tj = await db.from('tarjetas').select('nombre, dia_corte, activa').eq('user_id', uid).eq('activa', true);
  _skTarjetas = tj.data || [];
  await _skRecargarPeriodos();
}

async function _skRecargarPeriodos() {
  const pe = await db.from('periodos').select('anio, mes')
    .eq('user_id', CONFIG.USER_ID)
    .order('anio', { ascending: false })
    .order('mes', { ascending: false });
  _skPeriodos = pe.data || [];
}

// ----- Helpers -----
function _skPeriodoActivo() {
  if (_skPeriodos.length) return { anio: _skPeriodos[0].anio, mes: _skPeriodos[0].mes };
  const h = new Date();
  return { anio: h.getFullYear(), mes: h.getMonth() + 1 };
}
function _skPeriodoExiste(anio, mes) {
  return _skPeriodos.some(p => p.anio === anio && p.mes === mes);
}
// Crea el período (con duplicación de fijos vía RPC) si no existe. Devuelve true si quedó disponible.
async function _skAsegurarPeriodo(anio, mes) {
  if (_skPeriodoExiste(anio, mes)) return true;
  const { error } = await db.rpc('iniciar_nuevo_mes', { p_user_id: CONFIG.USER_ID, p_anio: anio, p_mes: mes });
  if (error) { console.error('iniciar_nuevo_mes:', error); return false; }
  await _skRecargarPeriodos();
  return true;
}
// Resuelve texto libre del usuario a una categoría existente (case-insensitive). Si no hay match,
// devuelve { nombre, nueva:true } usando el texto tal cual (no inventa en silencio: se marca como nueva).
function _skResolverCategoria(input, lista) {
  const t = (input || '').trim();
  if (!t) return null;
  const low = t.toLowerCase();
  const exact = lista.find(c => c.toLowerCase() === low);
  if (exact) return { nombre: exact, nueva: false };
  const parcial = lista.find(c => c.toLowerCase().includes(low) || low.includes(c.toLowerCase()));
  if (parcial) return { nombre: parcial, nueva: false };
  return { nombre: t, nueva: true };
}
function _skResolverTarjeta(input) {
  const t = (input || '').trim().toLowerCase();
  if (!t) return null;
  return _skTarjetas.find(tj => tj.nombre.toLowerCase() === t)
      || _skTarjetas.find(tj => tj.nombre.toLowerCase().includes(t) || t.includes(tj.nombre.toLowerCase()))
      || null;
}
function _skNormalizarFecha(fecha) {
  if (fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fecha;
  return fechaHoy(); // utils.js
}
function _skTipo(valor, def = 'Variable') {
  const t = (valor || '').trim().toLowerCase();
  if (t.startsWith('fij')) return 'Fijo';
  if (t.startsWith('var')) return 'Variable';
  return def;
}

// ==================== CATÁLOGO ====================
// Solo acciones de ESCRITURA. Las consultas las responde el asistente con el contexto
// financiero que el Edge Function le inyecta (totales por período/categoría, cuotas, etc.),
// por eso no hay habilidades de lectura: serían redundantes con ese contexto.
const SKILLS = {

  // -------------------- ESCRITURA --------------------
  crear_gasto: {
    tipo: 'escritura',
    description: 'Registra un nuevo gasto. Aplica la regla de corte de tarjeta (compras con tarjeta después del día de corte van al mes siguiente). Si hay cuotas, el gasto se marca como Fijo.',
    schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string', description: 'Descripción del gasto' },
        monto: { type: 'number', description: 'Monto en COP. Si hay cuotas, es el monto por cuota.' },
        categoria: { type: 'string', description: 'Categoría del gasto' },
        tipo: { type: 'string', enum: ['Fijo', 'Variable'], description: 'Fijo o Variable (por defecto Variable)' },
        con_tarjeta: { type: 'boolean', description: 'true si se pagó con tarjeta' },
        tarjeta: { type: 'string', description: 'Nombre de la tarjeta (si con_tarjeta es true)' },
        cuotas: { type: 'string', description: 'Formato "actual/total", ej "1/6". Opcional.' },
        fecha: { type: 'string', description: 'Fecha del gasto YYYY-MM-DD. Por defecto hoy.' },
      },
      required: ['nombre', 'monto', 'categoria'],
    },
    async preparar(args) {
      const monto = Number(args.monto);
      if (!args.nombre || !args.nombre.trim()) throw new Error('Falta el nombre del gasto.');
      if (!isFinite(monto) || monto <= 0) throw new Error('El monto debe ser un número mayor que cero.');

      const cuotas = (args.cuotas && parsearCuotas(args.cuotas)) ? args.cuotas.trim() : null;
      let tipo = _skTipo(args.tipo, 'Variable');
      if (cuotas) tipo = 'Fijo'; // regla: gasto a cuotas es Fijo

      const esTarjeta = !!(args.con_tarjeta || args.tarjeta);
      const tarjeta = esTarjeta ? _skResolverTarjeta(args.tarjeta) : null;
      if (esTarjeta && args.tarjeta && !tarjeta) {
        throw new Error(`No existe la tarjeta "${args.tarjeta}". Tarjetas disponibles: ${_skTarjetas.map(t => t.nombre).join(', ') || 'ninguna'}.`);
      }
      const diaCorte = tarjeta ? tarjeta.dia_corte : CONFIG.DIA_CORTE_DEFAULT;
      const fecha = _skNormalizarFecha(args.fecha);
      const { mes_periodo, anio_periodo } = calcularPeriodo(fecha, esTarjeta, diaCorte);
      const cat = _skResolverCategoria(args.categoria, _skCatGasto);

      const nuevoMes = !_skPeriodoExiste(anio_periodo, mes_periodo);
      const campos = [
        { label: 'Nombre', valor: args.nombre.trim() },
        { label: 'Monto', valor: formatearMoneda(monto) + (cuotas ? ' / cuota' : '') },
        { label: 'Categoría', valor: cat.nombre + (cat.nueva ? ' (nueva)' : '') },
        { label: 'Tipo', valor: tipo },
        { label: 'Medio', valor: esTarjeta ? `Tarjeta ${tarjeta ? tarjeta.nombre : args.tarjeta || ''}` : 'Efectivo' },
      ];
      if (cuotas) campos.push({ label: 'Cuotas', valor: cuotas });
      campos.push({ label: 'Período', valor: `${nombreMes(mes_periodo)} ${anio_periodo}` + (nuevoMes ? ' (se creará el mes)' : '') });

      return {
        titulo: 'Registrar un GASTO',
        campos,
        _payload: {
          user_id: CONFIG.USER_ID, nombre: args.nombre.trim(), monto,
          tipo_de_gasto: cat.nombre, gasto_fijo_variable: tipo,
          gastos_con_tarjeta: esTarjeta ? (tarjeta ? tarjeta.nombre : args.tarjeta) : null,
          cuotas, prioridad: 'Media', recaudado_pagado: false,
          fecha_gasto: fecha, mes_periodo, anio_periodo,
        },
      };
    },
    async ejecutar(prep) {
      const p = prep._payload;
      const ok = await _skAsegurarPeriodo(p.anio_periodo, p.mes_periodo);
      if (!ok) return { ok: false, mensaje: 'No se pudo preparar el período del gasto.' };
      const { error } = await db.from('gastos').insert(p);
      if (error) return { ok: false, mensaje: 'Error al crear el gasto: ' + error.message };
      return { ok: true, mensaje: `Gasto "${p.nombre}" por ${formatearMoneda(p.monto)} registrado en ${nombreMes(p.mes_periodo)} ${p.anio_periodo}.` };
    },
  },

  crear_ingreso: {
    tipo: 'escritura',
    description: 'Registra un nuevo ingreso en el período correspondiente a su fecha.',
    schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string' },
        monto: { type: 'number', description: 'Monto en COP' },
        categoria: { type: 'string', description: 'Categoría del ingreso' },
        tipo: { type: 'string', enum: ['Fijo', 'Variable'], description: 'Por defecto Variable' },
        fecha: { type: 'string', description: 'YYYY-MM-DD. Por defecto hoy.' },
      },
      required: ['nombre', 'monto', 'categoria'],
    },
    async preparar(args) {
      const monto = Number(args.monto);
      if (!args.nombre || !args.nombre.trim()) throw new Error('Falta el nombre del ingreso.');
      if (!isFinite(monto) || monto <= 0) throw new Error('El monto debe ser un número mayor que cero.');
      const tipo = _skTipo(args.tipo, 'Variable');
      const fecha = _skNormalizarFecha(args.fecha);
      const d = new Date(fecha + 'T00:00:00');
      const mes_periodo = d.getMonth() + 1, anio_periodo = d.getFullYear();
      const cat = _skResolverCategoria(args.categoria, _skCatIngreso);
      const nuevoMes = !_skPeriodoExiste(anio_periodo, mes_periodo);

      return {
        titulo: 'Registrar un INGRESO',
        campos: [
          { label: 'Nombre', valor: args.nombre.trim() },
          { label: 'Monto', valor: formatearMoneda(monto) },
          { label: 'Categoría', valor: cat.nombre + (cat.nueva ? ' (nueva)' : '') },
          { label: 'Tipo', valor: tipo },
          { label: 'Período', valor: `${nombreMes(mes_periodo)} ${anio_periodo}` + (nuevoMes ? ' (se creará el mes)' : '') },
        ],
        _payload: {
          user_id: CONFIG.USER_ID, nombre: args.nombre.trim(), monto,
          tipo_de_ingreso: cat.nombre, ingreso_fijo_variable: tipo,
          recaudado_pagado: false, fecha_ingreso: fecha, mes_periodo, anio_periodo,
        },
      };
    },
    async ejecutar(prep) {
      const p = prep._payload;
      const ok = await _skAsegurarPeriodo(p.anio_periodo, p.mes_periodo);
      if (!ok) return { ok: false, mensaje: 'No se pudo preparar el período del ingreso.' };
      const { error } = await db.from('ingresos').insert(p);
      if (error) return { ok: false, mensaje: 'Error al crear el ingreso: ' + error.message };
      return { ok: true, mensaje: `Ingreso "${p.nombre}" por ${formatearMoneda(p.monto)} registrado en ${nombreMes(p.mes_periodo)} ${p.anio_periodo}.` };
    },
  },

  crear_gasto_anual: {
    tipo: 'escritura',
    description: 'Crea un gasto anual (se paga una vez al año) con un plan de pago diferido en varios meses. El plan se materializa como gastos fijos de categoría "Gasto anual" en los meses ya existentes.',
    schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string' },
        monto_total: { type: 'number', description: 'Monto total del gasto anual en COP' },
        num_cuotas: { type: 'integer', description: 'En cuántos meses repartir (distribución uniforme desde mes_inicio)' },
        mes_inicio: { type: 'integer', description: 'Mes de inicio del plan, 1-12. Por defecto el mes actual.' },
        anio_inicio: { type: 'integer', description: 'Año de inicio del plan. Por defecto el año actual.' },
        fecha_vencimiento: { type: 'string', description: 'YYYY-MM-DD opcional' },
      },
      required: ['nombre', 'monto_total', 'num_cuotas'],
    },
    async preparar(args) {
      const total = Number(args.monto_total);
      const num = parseInt(args.num_cuotas, 10);
      if (!args.nombre || !args.nombre.trim()) throw new Error('Falta el nombre del gasto anual.');
      if (!isFinite(total) || total <= 0) throw new Error('El monto total debe ser mayor que cero.');
      if (!num || num < 1) throw new Error('num_cuotas debe ser un entero >= 1.');

      const act = _skPeriodoActivo();
      let mes = parseInt(args.mes_inicio, 10) || act.mes;
      let anio = parseInt(args.anio_inicio, 10) || act.anio;

      // Distribución uniforme con ajuste del último para cuadrar el total exacto.
      const base = Math.floor(total / num);
      const plan = [];
      for (let i = 0; i < num; i++) {
        const monto = (i === num - 1) ? (total - base * (num - 1)) : base;
        plan.push({ mes_periodo: mes, anio_periodo: anio, monto });
        mes++; if (mes > 12) { mes = 1; anio++; }
      }
      const rango = `${nombreMes(plan[0].mes_periodo)} ${plan[0].anio_periodo} → ${nombreMes(plan[num - 1].mes_periodo)} ${plan[num - 1].anio_periodo}`;

      return {
        titulo: 'Crear un GASTO ANUAL (plan diferido)',
        campos: [
          { label: 'Nombre', valor: args.nombre.trim() },
          { label: 'Monto total', valor: formatearMoneda(total) },
          { label: 'Cuotas', valor: `${num} (≈ ${formatearMoneda(base)} c/u)` },
          { label: 'Rango', valor: rango },
          { label: 'Categoría', valor: CATEGORIA_GASTO_ANUAL_SK },
        ],
        _payload: {
          nombre: args.nombre.trim(), monto_total: total,
          fecha_vencimiento: (args.fecha_vencimiento && /^\d{4}-\d{2}-\d{2}$/.test(args.fecha_vencimiento)) ? args.fecha_vencimiento : null,
          plan,
        },
      };
    },
    async ejecutar(prep) {
      const { nombre, monto_total, fecha_vencimiento, plan } = prep._payload;
      // 1) Asegurar la categoría de sistema "Gasto anual".
      const { data: catExist } = await db.from('categorias_gasto').select('id')
        .eq('user_id', CONFIG.USER_ID).ilike('nombre', CATEGORIA_GASTO_ANUAL_SK).maybeSingle();
      if (!catExist) {
        await db.from('categorias_gasto').insert({
          user_id: CONFIG.USER_ID, nombre: CATEGORIA_GASTO_ANUAL_SK, color: '#0EA5E9', icono: '📆', activa: true,
        });
      }
      // 2) Cabecera del gasto anual.
      const { data: ga, error: errGa } = await db.from('gastos_anuales')
        .insert({ user_id: CONFIG.USER_ID, nombre, monto_total, fecha_vencimiento, notas: null })
        .select().single();
      if (errGa || !ga) return { ok: false, mensaje: 'Error al crear el gasto anual: ' + (errGa?.message || '') };
      // 3) Filas del plan.
      const { error: errPlan } = await db.from('gastos_anuales_plan')
        .insert(plan.map(p => ({ gasto_anual_id: ga.id, mes_periodo: p.mes_periodo, anio_periodo: p.anio_periodo, monto: p.monto })));
      if (errPlan) return { ok: false, mensaje: 'Error al guardar el plan: ' + errPlan.message };
      // 4) Materializar como gasto fijo SOLO en períodos ya existentes (igual que la app).
      await _skRecargarPeriodos();
      let materializados = 0;
      for (const p of plan) {
        if (!_skPeriodoExiste(p.anio_periodo, p.mes_periodo)) continue;
        const fecha = `${p.anio_periodo}-${String(p.mes_periodo).padStart(2, '0')}-01`;
        const { error } = await db.from('gastos').insert({
          user_id: CONFIG.USER_ID, nombre, monto: p.monto, tipo_de_gasto: CATEGORIA_GASTO_ANUAL_SK,
          gasto_fijo_variable: 'Fijo', prioridad: 'Media', recaudado_pagado: false,
          fecha_gasto: fecha, mes_periodo: p.mes_periodo, anio_periodo: p.anio_periodo, gasto_anual_id: ga.id,
        });
        if (!error) materializados++;
      }
      return { ok: true, mensaje: `Gasto anual "${nombre}" creado con ${plan.length} cuotas (${materializados} ya aplicadas a meses existentes; el resto se aplicará al crear esos meses).` };
    },
  },

  marcar_pagado: {
    tipo: 'escritura',
    description: 'Marca un gasto del período activo como pagado, buscándolo por nombre.',
    schema: {
      type: 'object',
      properties: { nombre: { type: 'string', description: 'Nombre (o parte) del gasto a marcar como pagado' } },
      required: ['nombre'],
    },
    async preparar(args) {
      if (!args.nombre || !args.nombre.trim()) throw new Error('Indica el nombre del gasto a marcar.');
      const act = _skPeriodoActivo();
      const { data } = await db.from('gastos').select('id, nombre, monto, recaudado_pagado')
        .eq('user_id', CONFIG.USER_ID).eq('anio_periodo', act.anio).eq('mes_periodo', act.mes)
        .ilike('nombre', `%${args.nombre.trim()}%`);
      const pendientes = (data || []).filter(g => !g.recaudado_pagado);
      if (!data || data.length === 0) throw new Error(`No encontré ningún gasto que coincida con "${args.nombre}" en el período activo.`);
      if (pendientes.length === 0) throw new Error(`"${data[0].nombre}" ya estaba marcado como pagado.`);
      if (pendientes.length > 1) {
        throw new Error(`Hay ${pendientes.length} gastos que coinciden: ${pendientes.map(g => `${g.nombre} (${formatearMoneda(g.monto)})`).join(', ')}. Pide al usuario que precise cuál.`);
      }
      const g = pendientes[0];
      return {
        titulo: 'Marcar gasto como PAGADO',
        campos: [
          { label: 'Gasto', valor: g.nombre },
          { label: 'Monto', valor: formatearMoneda(g.monto) },
          { label: 'Período', valor: `${nombreMes(act.mes)} ${act.anio}` },
        ],
        _payload: { id: g.id, nombre: g.nombre },
      };
    },
    async ejecutar(prep) {
      const { error } = await db.from('gastos').update({ recaudado_pagado: true }).eq('id', prep._payload.id);
      if (error) return { ok: false, mensaje: 'Error al marcar como pagado: ' + error.message };
      return { ok: true, mensaje: `"${prep._payload.nombre}" marcado como pagado.` };
    },
  },

  marcar_recibido: {
    tipo: 'escritura',
    description: 'Marca un ingreso del período activo como recibido, buscándolo por nombre.',
    schema: {
      type: 'object',
      properties: { nombre: { type: 'string', description: 'Nombre (o parte) del ingreso a marcar como recibido' } },
      required: ['nombre'],
    },
    async preparar(args) {
      if (!args.nombre || !args.nombre.trim()) throw new Error('Indica el nombre del ingreso a marcar.');
      const act = _skPeriodoActivo();
      const { data } = await db.from('ingresos').select('id, nombre, monto, recaudado_pagado')
        .eq('user_id', CONFIG.USER_ID).eq('anio_periodo', act.anio).eq('mes_periodo', act.mes)
        .ilike('nombre', `%${args.nombre.trim()}%`);
      const pendientes = (data || []).filter(i => !i.recaudado_pagado);
      if (!data || data.length === 0) throw new Error(`No encontré ningún ingreso que coincida con "${args.nombre}" en el período activo.`);
      if (pendientes.length === 0) throw new Error(`"${data[0].nombre}" ya estaba marcado como recibido.`);
      if (pendientes.length > 1) {
        throw new Error(`Hay ${pendientes.length} ingresos que coinciden: ${pendientes.map(i => `${i.nombre} (${formatearMoneda(i.monto)})`).join(', ')}. Pide al usuario que precise cuál.`);
      }
      const i = pendientes[0];
      return {
        titulo: 'Marcar ingreso como RECIBIDO',
        campos: [
          { label: 'Ingreso', valor: i.nombre },
          { label: 'Monto', valor: formatearMoneda(i.monto) },
          { label: 'Período', valor: `${nombreMes(act.mes)} ${act.anio}` },
        ],
        _payload: { id: i.id, nombre: i.nombre },
      };
    },
    async ejecutar(prep) {
      const { error } = await db.from('ingresos').update({ recaudado_pagado: true }).eq('id', prep._payload.id);
      if (error) return { ok: false, mensaje: 'Error al marcar como recibido: ' + error.message };
      return { ok: true, mensaje: `"${prep._payload.nombre}" marcado como recibido.` };
    },
  },
};

// Serializa el catálogo al formato `tools` de Ollama/OpenAI.
function getToolSchemas() {
  return Object.entries(SKILLS).map(([name, s]) => ({
    type: 'function',
    function: { name, description: s.description, parameters: s.schema },
  }));
}
