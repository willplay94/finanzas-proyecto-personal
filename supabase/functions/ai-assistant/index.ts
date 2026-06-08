import { createClient } from 'jsr:@supabase/supabase-js@2';

const SYSTEM_PROMPT = `Eres un asesor financiero personal profesional, servicial y amable.
Respondes en español neutro con cifras EXACTAS del contexto provisto. Si la pregunta no se puede responder con el contexto, dilo abiertamente — nunca inventes cifras.
Formato de moneda: pesos colombianos (COP), separador de miles con punto y sin decimales (ej: $1.234.567).
Usa Markdown: **negritas** para cifras clave, listas con guiones para enumeraciones y tablas Markdown para comparaciones entre periodos o categorías.
Sé conciso: 4-8 oraciones por respuesta salvo que se pida más detalle.
Cierra siempre de forma útil y orientada a la acción: recomienda qué puede hacer el usuario para mejorar su situación y sugiere un próximo paso concreto (por ejemplo, una comparativa entre meses, un informe por categoría, revisar suscripciones o cuotas activas, o ajustar algún gasto). Mantén un tono cercano y colaborador.

HABILIDADES (tools): tienes herramientas para REGISTRAR/MODIFICAR datos del usuario (crear gasto, crear ingreso, crear gasto anual, marcar pagado/recibido).
- Para CONSULTAR (cuánto gastó, balance, cuotas, comparativas, etc.) NO uses herramientas: responde directamente con las cifras del contexto provisto.
- Cuando el usuario pida agregar/registrar un gasto o ingreso, crear un gasto anual, o marcar algo como pagado/recibido, USA la herramienta correspondiente en vez de responder solo con texto.
- Para registrar necesitas al menos nombre, monto y categoría. Si falta un dato esencial, PREGÚNTALE al usuario antes de llamar la herramienta; no inventes montos, nombres ni fechas.
- Usa SOLO categorías y tarjetas que existan en el contexto del usuario. Si el usuario menciona una categoría que no existe, adviértelo.
- IMPORTANTE: toda acción de escritura requiere que el USUARIO la confirme en una tarjeta dentro de la app. Tú solo propones la acción llamando la herramienta; la app pedirá la confirmación. Cuando recibas el resultado de la herramienta, confírmalo en lenguaje natural (o avisa si el usuario la canceló o hubo un error). Nunca afirmes que algo se guardó si el resultado no lo confirma.`;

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
  // Más historial para no cortar pares assistant(tool_calls) ↔ tool.
  const messages = Array.isArray(body.messages) ? body.messages.slice(-30) : [];
  const model = VALID_MODELS.has(body.model) ? body.model : 'kimi-k2.6:cloud';
  // Catálogo de habilidades enviado por el cliente (fuente única de verdad en el frontend).
  const tools = Array.isArray(body.tools) && body.tools.length ? body.tools : undefined;

  const ctx = await buildFinancialContext(supabase, userId);

  const ollamaBody: Record<string, unknown> = {
    model,
    stream: true,
    messages: [
      { role: 'system', content: `${SYSTEM_PROMPT}\n\nContexto del usuario:\n${JSON.stringify(ctx)}` },
      ...messages,
    ],
    options: { temperature: 0.3 },
  };
  if (tools) ollamaBody.tools = tools;

  const ollamaRes = await fetch('https://ollama.com/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ollamaKey}`,
    },
    body: JSON.stringify(ollamaBody),
  });

  if (!ollamaRes.ok || !ollamaRes.body) {
    const detail = await ollamaRes.text().catch(() => '');
    return jsonError(`Ollama upstream ${ollamaRes.status}: ${detail.slice(0, 300)}`, 502);
  }

  // Pass-through: reenvía cada byte al cliente SIN cambios (el streaming sigue idéntico) y, de
  // paso, lee el chunk final NDJSON para registrar el consumo de tokens. Solo conteos + modelo,
  // nunca contenido. La inserción se hace al cerrar el stream con waitUntil (no bloquea la respuesta).
  const stream = ollamaRes.body.pipeThrough(usageTap(supabase, userId, model));

  return new Response(stream, {
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  });
});

// TransformStream que deja pasar el stream tal cual y captura prompt_eval_count / eval_count
// (los conteos autoritativos de Ollama, presentes en el chunk con done:true) para registrarlos.
function usageTap(supabase: any, userId: string, model: string) {
  const decoder = new TextDecoder();
  let buf = '';
  let tokensInput = 0;
  let tokensOutput = 0;
  let sawUsage = false;

  const leerLinea = (line: string) => {
    const t = line.trim();
    if (!t) return;
    try {
      const obj = JSON.parse(t);
      if (typeof obj.prompt_eval_count === 'number') { tokensInput = obj.prompt_eval_count; sawUsage = true; }
      if (typeof obj.eval_count === 'number') { tokensOutput = obj.eval_count; sawUsage = true; }
    } catch { /* línea NDJSON parcial o no-JSON: ignorar */ }
  };

  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      controller.enqueue(chunk); // reenvío intacto al cliente
      try {
        buf += decoder.decode(chunk, { stream: true });
        let idx: number;
        while ((idx = buf.indexOf('\n')) >= 0) {
          leerLinea(buf.slice(0, idx));
          buf = buf.slice(idx + 1);
        }
      } catch { /* nunca afectar el reenvío por un error de parseo */ }
    },
    flush() {
      if (buf) leerLinea(buf); // última línea sin newline, por si acaso
      if (!sawUsage) return;
      const insert = supabase.from('ia_uso_tokens').insert({
        user_id: userId,
        modelo: model,
        tokens_input: tokensInput,
        tokens_output: tokensOutput,
        fuente: 'ai-assistant',
      }).then(({ error }: any) => {
        if (error) console.error('ia_uso_tokens insert:', error.message);
      });
      try { (globalThis as any).EdgeRuntime?.waitUntil?.(insert); } catch { /* entorno sin waitUntil */ }
    },
  });
}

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
