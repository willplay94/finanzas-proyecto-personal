import { createClient } from 'jsr:@supabase/supabase-js@2';

// Edge Function ai-analytics: genera textos de análisis (insights, recomendaciones, resumen
// mensual) con Ollama Cloud a partir del contexto financiero del usuario. A diferencia de
// ai-assistant NO es conversacional ni streaming: una llamada → un texto Markdown.
// Los cálculos numéricos NO se hacen aquí: el frontend manda agregados ya calculados (modo
// insights) o el modelo lee el contexto crudo (recomendaciones/resumen). La IA interpreta.

const BASE_PROMPT = `Eres un analista de finanzas personales profesional, directo y útil.
Respondes en español neutro. Todas las cifras que menciones deben salir EXACTAMENTE de los datos provistos — nunca inventes ni estimes cifras que no estén.
Formato de moneda: pesos colombianos (COP), separador de miles con punto y sin decimales (ej: $1.234.567).
Usa Markdown: **negritas** para cifras clave y listas con guiones. No uses encabezados (#).`;

const MODE_PROMPTS: Record<string, { system: string; user: string }> = {
  insights: {
    system: `${BASE_PROMPT}
Recibirás AGREGADOS ya calculados sobre los últimos meses del usuario (series de balance, tops de gastos y categorías, gastos recurrentes detectados por nombre, gastos hormiga, gastos inusuales, compromiso futuro de cuotas y tasa de ahorro).
Genera entre 3 y 5 INSIGHTS accionables y específicos. Un insight une dos o más datos y dice qué hacer al respecto (ej: tendencia de una categoría + impacto en el balance). Prioriza lo que más mueve la aguja. Lista Markdown con guiones, máximo 2 oraciones por insight.`,
    user: 'Genera los insights a partir de los agregados.',
  },
  recomendaciones: {
    system: `${BASE_PROMPT}
Genera EXACTAMENTE 3 recomendaciones de ahorro específicas y accionables basadas SOLO en el contexto del usuario (gastos por categoría, fijos vs variables, cuotas activas, suscripciones, pendientes). Cada recomendación: un bullet con la cifra COP relevante en negrita y el ahorro estimado SOLO si se deduce directamente de los datos.`,
    user: 'Genera las 3 recomendaciones de ahorro.',
  },
  resumen: {
    system: `${BASE_PROMPT}
Resume el período más reciente del contexto en 4 a 6 oraciones de prosa (sin lista): balance del mes (ingresos vs gastos), las 2-3 categorías que más pesaron, comparación con el mes anterior si hay datos, y cierra con una observación accionable. Tono cercano pero profesional.`,
    user: 'Genera el resumen del mes.',
  },
};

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
  const modo = typeof body.modo === 'string' && MODE_PROMPTS[body.modo] ? body.modo : null;
  if (!modo) {
    return jsonError(`Modo inválido. Usa: ${Object.keys(MODE_PROMPTS).join(', ')}`, 400);
  }
  const model = VALID_MODELS.has(body.model) ? body.model : 'kimi-k2.6:cloud';

  const ctx = await buildFinancialContext(supabase, userId);

  // Para insights el frontend manda agregados ya calculados (JS puro). Se acota el tamaño
  // para no inflar el prompt si algún día el cliente manda de más.
  let userContent = MODE_PROMPTS[modo].user;
  if (modo === 'insights') {
    let agregados = '';
    try { agregados = JSON.stringify(body.agregados ?? {}); } catch { agregados = '{}'; }
    if (agregados.length > 20000) agregados = agregados.slice(0, 20000);
    userContent = `Agregados calculados:\n${agregados}\n\n${MODE_PROMPTS[modo].user}`;
  }

  const ollamaRes = await fetch('https://ollama.com/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ollamaKey}`,
    },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: 'system', content: `${MODE_PROMPTS[modo].system}\n\nContexto del usuario:\n${JSON.stringify(ctx)}` },
        { role: 'user', content: userContent },
      ],
      options: { temperature: 0.5 },
    }),
  });

  if (!ollamaRes.ok) {
    const detail = await ollamaRes.text().catch(() => '');
    return jsonError(`Ollama upstream ${ollamaRes.status}: ${detail.slice(0, 300)}`, 502);
  }

  const data = await ollamaRes.json().catch(() => null);
  const resultado = data?.message?.content;
  if (!resultado) {
    return jsonError('Respuesta vacía del modelo', 502);
  }

  // Registro de consumo (solo conteos + modelo, nunca contenido), igual que ai-assistant.
  const tokensInput = typeof data.prompt_eval_count === 'number' ? data.prompt_eval_count : 0;
  const tokensOutput = typeof data.eval_count === 'number' ? data.eval_count : 0;
  if (tokensInput || tokensOutput) {
    const insert = supabase.from('ia_uso_tokens').insert({
      user_id: userId,
      modelo: model,
      tokens_input: tokensInput,
      tokens_output: tokensOutput,
      fuente: 'ai-analytics',
    }).then(({ error }: any) => {
      if (error) console.error('ia_uso_tokens insert:', error.message);
    });
    try { (globalThis as any).EdgeRuntime?.waitUntil?.(insert); } catch { /* entorno sin waitUntil */ }
  }

  return new Response(JSON.stringify({ resultado, modelo: model }), {
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
});

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

// Mismo contexto compacto que ai-assistant (últimos 3 periodos + fijos + tarjetas).
// Copia local: las Edge Functions se despliegan aisladas y no comparten módulos.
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
