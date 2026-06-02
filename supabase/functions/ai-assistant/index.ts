import { createClient } from 'jsr:@supabase/supabase-js@2';

const SYSTEM_PROMPT = `Eres un asesor financiero personal profesional, servicial y amable.
Respondes en español neutro con cifras EXACTAS del contexto provisto. Si la pregunta no se puede responder con el contexto, dilo abiertamente — nunca inventes cifras.
Formato de moneda: pesos colombianos (COP), separador de miles con punto y sin decimales (ej: $1.234.567).
Usa Markdown: **negritas** para cifras clave, listas con guiones para enumeraciones y tablas Markdown para comparaciones entre periodos o categorías.
Sé conciso: 4-8 oraciones por respuesta salvo que se pida más detalle.
Cierra siempre de forma útil y orientada a la acción: recomienda qué puede hacer el usuario para mejorar su situación y sugiere un próximo paso concreto (por ejemplo, una comparativa entre meses, un informe por categoría, revisar suscripciones o cuotas activas, o ajustar algún gasto). Mantén un tono cercano y colaborador.`;

const VALID_MODELS = new Set([
  'kimi-k2.6:cloud',
  'glm-5.1:cloud',
  'deepseek-v4-flash:cloud',
  'deepseek-v4-pro:cloud',
  'gemma4:31b-cloud',
  'gpt-oss:120b-cloud',
]);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: CORS_HEADERS });
  }

  const auth = req.headers.get('Authorization');
  if (!auth) {
    return jsonError('Falta header Authorization', 401);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: auth } } }
  );

  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData?.user) {
    return jsonError('Sesión inválida o expirada', 401);
  }
  const userId = userData.user.id;

  const ollamaKey = Deno.env.get('OLLAMA_API_KEY');
  if (!ollamaKey) {
    return jsonError('Falta OLLAMA_API_KEY en el servidor', 500);
  }

  let body: any = {};
  try { body = await req.json(); } catch { /* ignore */ }
  const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
  const model = VALID_MODELS.has(body.model) ? body.model : 'kimi-k2.6:cloud';

  const ctx = await buildFinancialContext(supabase, userId);

  const ollamaRes = await fetch('https://ollama.com/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ollamaKey}`,
    },
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: 'system', content: `${SYSTEM_PROMPT}\n\nContexto del usuario:\n${JSON.stringify(ctx)}` },
        ...messages,
      ],
      options: { temperature: 0.3 },
    }),
  });

  if (!ollamaRes.ok || !ollamaRes.body) {
    const detail = await ollamaRes.text().catch(() => '');
    return jsonError(`Ollama upstream ${ollamaRes.status}: ${detail.slice(0, 300)}`, 502);
  }

  return new Response(ollamaRes.body, {
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  });
});

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

async function buildFinancialContext(supabase: any, userId: string) {
  const { data: periodos } = await supabase
    .from('periodos')
    .select('id, anio, mes, estado')
    .eq('user_id', userId)
    .order('anio', { ascending: false })
    .order('mes', { ascending: false })
    .limit(3);

  if (!periodos?.length) {
    return { error: 'El usuario no tiene periodos cargados todavía.' };
  }

  const periodoActivo = periodos[0];
  const anios = [...new Set(periodos.map((p: any) => p.anio))];
  const mesesMin = Math.min(...periodos.map((p: any) => p.mes));
  const mesesMax = Math.max(...periodos.map((p: any) => p.mes));

  const [gastosRes, ingresosRes, configFijosRes, configIngresosRes, tarjetasRes] = await Promise.all([
    supabase
      .from('gastos')
      .select('monto, tipo_de_gasto, gasto_fijo_variable, gastos_con_tarjeta, cuotas, recaudado_pagado, fecha_gasto, mes_periodo, anio_periodo, prioridad')
      .eq('user_id', userId)
      .in('anio_periodo', anios)
      .gte('mes_periodo', mesesMin)
      .lte('mes_periodo', mesesMax),
    supabase
      .from('ingresos')
      .select('monto, tipo_de_ingreso, ingreso_fijo_variable, recaudado_pagado, fecha_ingreso, mes_periodo, anio_periodo')
      .eq('user_id', userId)
      .in('anio_periodo', anios)
      .gte('mes_periodo', mesesMin)
      .lte('mes_periodo', mesesMax),
    supabase
      .from('config_gastos_fijos')
      .select('monto, tipo_de_gasto, gastos_con_tarjeta, cuotas, prioridad')
      .eq('user_id', userId),
    supabase
      .from('config_ingresos_fijos')
      .select('monto, tipo_de_ingreso')
      .eq('user_id', userId),
    supabase
      .from('tarjetas')
      .select('nombre, tipo, dia_corte, activa')
      .eq('user_id', userId),
  ]);

  const gastos = gastosRes.data || [];
  const ingresos = ingresosRes.data || [];

  const periodoLabel = (p: any) => `${p.anio}-${String(p.mes).padStart(2, '0')}`;
  const periodoActivoLabel = periodoLabel(periodoActivo);

  const resumenPorPeriodo = periodos.map((p: any) => {
    const gP = gastos.filter((g: any) => g.anio_periodo === p.anio && g.mes_periodo === p.mes);
    const iP = ingresos.filter((i: any) => i.anio_periodo === p.anio && i.mes_periodo === p.mes);
    const totalGastos = gP.reduce((s: number, g: any) => s + Number(g.monto || 0), 0);
    const totalIngresos = iP.reduce((s: number, i: any) => s + Number(i.monto || 0), 0);
    const porCategoria: Record<string, number> = {};
    gP.forEach((g: any) => {
      const k = g.tipo_de_gasto || 'Sin categoría';
      porCategoria[k] = (porCategoria[k] || 0) + Number(g.monto || 0);
    });
    return {
      periodo: periodoLabel(p),
      total_gastos: round2(totalGastos),
      total_ingresos: round2(totalIngresos),
      balance: round2(totalIngresos - totalGastos),
      gastos_por_categoria: Object.fromEntries(
        Object.entries(porCategoria).map(([k, v]) => [k, round2(v)])
      ),
      gastos_fijos: round2(gP.filter((g: any) => g.gasto_fijo_variable === 'Fijo').reduce((s: number, g: any) => s + Number(g.monto || 0), 0)),
      gastos_variables: round2(gP.filter((g: any) => g.gasto_fijo_variable === 'Variable').reduce((s: number, g: any) => s + Number(g.monto || 0), 0)),
      gastos_con_tarjeta: round2(gP.filter((g: any) => g.gastos_con_tarjeta).reduce((s: number, g: any) => s + Number(g.monto || 0), 0)),
      gastos_efectivo: round2(gP.filter((g: any) => !g.gastos_con_tarjeta).reduce((s: number, g: any) => s + Number(g.monto || 0), 0)),
      pendientes_pago: gP.filter((g: any) => !g.recaudado_pagado).length,
    };
  });

  const cuotasActivas = gastos
    .filter((g: any) => g.cuotas && g.anio_periodo === periodoActivo.anio && g.mes_periodo === periodoActivo.mes)
    .map((g: any) => ({ cuotas: g.cuotas, monto: round2(Number(g.monto || 0)), categoria: g.tipo_de_gasto }));

  return {
    periodo_activo: periodoActivoLabel,
    fecha_actual: new Date().toISOString().slice(0, 10),
    resumen_por_periodo: resumenPorPeriodo,
    fijos_configurados: {
      gastos: (configFijosRes.data || []).map((c: any) => ({
        monto: Number(c.monto || 0), categoria: c.tipo_de_gasto,
        con_tarjeta: !!c.gastos_con_tarjeta, cuotas: c.cuotas || null,
      })),
      ingresos: (configIngresosRes.data || []).map((i: any) => ({
        monto: Number(i.monto || 0), categoria: i.tipo_de_ingreso,
      })),
      total_gastos_fijos_mensual: round2((configFijosRes.data || []).reduce((s: number, c: any) => s + Number(c.monto || 0), 0)),
      total_ingresos_fijos_mensual: round2((configIngresosRes.data || []).reduce((s: number, i: any) => s + Number(i.monto || 0), 0)),
    },
    cuotas_activas: cuotasActivas,
    tarjetas: (tarjetasRes.data || []).filter((t: any) => t.activa).map((t: any) => ({
      nombre: t.nombre, tipo: t.tipo, dia_corte: t.dia_corte,
    })),
  };
}

function round2(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}
