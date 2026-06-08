# PLAN — Asistente con Habilidades (skills estilo MCP)

> **Estado:** plan / diseño. NO implementado todavía. Pendiente de aprobación de William.
> **Tarea Notion:** "IA: asistente conversacional más robusto — habilidades para ingresar gastos / ingresos / gastos anuales y hacer cambios, siempre con aprobación del usuario" (Alta).
> **Objetivo:** convertir el asistente de **solo-lectura** a uno que **ejecuta acciones** dentro del software a través de un catálogo de *habilidades* invocables por la IA — el mismo patrón mental que las conexiones **MCP**: un registro de herramientas con esquema, que el modelo decide usar, con **humano en el loop** antes de cualquier escritura.

---

## 1. La analogía con MCP

| Concepto MCP | Equivalente en este asistente |
|---|---|
| **Servidor MCP** (expone tools) | Registro de habilidades en el frontend (`js/asistente-skills.js`) — única fuente de verdad |
| **Tool** (name + JSON schema + handler) | **Habilidad**: `{ name, description, parameters (JSON schema), tipo: 'lectura'|'escritura', ejecutar(args) }` |
| **Transport** (stdio/http) | Edge Function `ai-assistant` + el campo `tools` de `POST /api/chat` de Ollama (function calling) |
| **El modelo decide qué tool llamar** | El LLM emite `tool_calls` en el stream NDJSON |
| **Human-in-the-loop / permisos** | **Tarjeta de confirmación** en la UI: ninguna escritura ocurre sin que William pulse *Confirmar* |

La idea clave: **una habilidad = una herramienta tipo MCP**. Su `description` + `parameters` se serializan y se mandan al modelo como `tools`; su `ejecutar()` corre en el cliente (que ya tiene el `db` de Supabase autenticado).

---

## 2. Arquitectura

### 2.1 Flujo de una conversación con habilidades

```
Usuario: "agrégame un gasto de 50.000 en comida con la tarjeta Visa"
   │
   ▼
[ asistente.js ] ──messages + tools (schemas de habilidades)──► [ Edge Fn ai-assistant ] ──► [ Ollama Cloud ]
   │                                                                                              │
   │ ◄──────────────── stream NDJSON: message.tool_calls = crear_gasto({...}) ◄──────────────────┘
   ▼
¿La habilidad es de LECTURA o ESCRITURA?
   ├── LECTURA  → el cliente ejecuta la query YA (es segura) → manda el resultado como turno `tool` → el modelo responde en lenguaje natural
   └── ESCRITURA→ el cliente RENDERIZA una TARJETA DE CONFIRMACIÓN con los datos exactos a crear/modificar
                     ├── Confirmar → ejecutar `db.from(...).insert/update(...)` → mandar resultado como turno `tool` → el modelo confirma ("Listo, agregué...")
                     └── Cancelar  → mandar turno `tool` = "usuario canceló" → el modelo lo acusa
```

### 2.2 Por qué las escrituras corren en el **cliente** y no en el Edge Function

- **Cumple "siempre con aprobación":** la acción físicamente no se dispara hasta que el usuario pulsa *Confirmar* en su navegador. El servidor nunca escribe a ciegas.
- **Reusa la lógica existente:** la creación de gastos ya vive en `gastos.js` (con `calcularPeriodo()`, validación de cuotas, auto-creación de `config_gastos_fijos`, etc.). Las habilidades reutilizan esas funciones en vez de duplicar reglas de negocio en el Edge Function.
- **RLS-ready:** cuando se active RLS, el `db` del cliente ya va con el JWT del usuario.

El Edge Function solo orquesta la conversación y el protocolo de tool-calls (no ejecuta acciones de negocio).

---

## 3. Catálogo inicial de habilidades

### 3.1 Lectura (sin confirmación — seguras)
- `consultar_balance(anio, mes)` — total ingresos/gastos/balance del periodo.
- `consultar_gastos(filtros)` — por categoría / tipo / pagado / periodo.
- `consultar_ingresos(filtros)`.
- `consultar_cuotas_activas()` — deuda pendiente en cuotas.
- `consultar_suscripciones()`.
- `consultar_gastos_anuales()`.

> Hoy el contexto financiero ya se "front-loadea" en el `system`. Estas habilidades permiten al modelo **pedir datos puntuales bajo demanda** (V2 tool-calls de la tarjeta original), más preciso y escalable que mandar todo siempre.

### 3.2 Escritura (requieren tarjeta de confirmación)

**Alcance V1 acordado con William (las 3 acciones más frecuentes del día a día):**
- ✅ `crear_gasto({ nombre, monto, categoria, tipo, con_tarjeta, tarjeta?, cuotas?, fecha? })`
  - Reusa el flujo de `gastos.js`: `calcularPeriodo()`, forzar "Fijo" si hay cuotas, auto-crear `config_gastos_fijos`.
- ✅ `crear_ingreso({ nombre, monto, categoria, tipo, fecha? })`.
- ✅ `marcar_pagado({ gasto_id })` / `marcar_recibido({ ingreso_id })` — toggle `recaudado_pagado`.

**Diferidas a fases posteriores (no entran en V1):**
- `crear_gasto_anual({ nombre, monto_total, distribucion[] })` — crea `gastos_anuales` + `gastos_anuales_plan`.
- `crear_categoria({ nombre, tipo })` — solo si el modelo necesita una categoría inexistente (confirmación aparte).

### 3.3 Fuera de alcance V1 (peligrosas / posteriores)
- `eliminar_gasto` / `editar_gasto` — borrado/edición masiva → fase tardía, con doble confirmación.
- Nada que cierre periodos, borre en lote, o toque credenciales.

---

## 4. Diseño de la "tarjeta de confirmación" (el corazón del requisito)

Cuando llega un `tool_call` de escritura, en vez de ejecutar, el chat inserta una tarjeta:

```
┌─────────────────────────────────────────────┐
│ 🟦 La IA quiere crear un GASTO                │
│  Nombre:     Comida                           │
│  Monto:      $50.000                          │
│  Categoría:  Alimentación                     │
│  Tipo:       Variable · con tarjeta Visa      │
│  Periodo:    Junio 2026   (calculado)         │
│                                               │
│        [ Cancelar ]   [ Confirmar y crear ]   │
└─────────────────────────────────────────────┘
```

- Muestra **exactamente** lo que se va a escribir (incl. el periodo ya calculado por `calcularPeriodo()`, para que no haya sorpresas con la fecha de corte de tarjetas).
- **Validación previa en el cliente** (no se confía en el LLM): monto numérico > 0, categoría existe (si no, ofrecer crearla), fecha válida, tarjeta existe.
- Solo *Confirmar* dispara el `insert`. Tras éxito, se manda el resultado al modelo y este cierra en lenguaje natural.
- Si hay varias acciones en un turno, una tarjeta por acción.

---

## 5. Cambios técnicos por archivo

- **`js/asistente-skills.js`** (NUEVO) — registro de habilidades: schema + `tipo` + `ejecutar()`. Exporta `SKILLS` y `getToolSchemas()`.
- **`js/asistente.js`** — el loop de streaming aprende a detectar `message.tool_calls`; despacha a lectura (auto) o escritura (tarjeta); maneja el turno `tool` de vuelta y el re-prompt al modelo. Render de tarjetas de confirmación.
- **`supabase/functions/ai-assistant/index.ts`** — añadir `tools` al body de `/api/chat`; ajustar el system prompt para enseñar al modelo a usar habilidades y a **no inventar acciones**; manejar `tool` role en el historial.
- **`css/asistente.css`** — estilos de la tarjeta de confirmación y badges de habilidad.
- **Reuso:** funciones de creación de `gastos.js`, `ingresos.js`, `gastos-anuales.js` (refactor mínimo para poder llamarlas desde las habilidades sin pasar por el formulario).

---

## 6. Fases de implementación (incremental, de menor a mayor riesgo)

| Fase | Alcance | Riesgo | Entregable verificable |
|---|---|---|---|
| **0. Spike** | Confirmar que el/los modelo(s) de Ollama Cloud soportan `tools` (function calling) de forma fiable. Elegir modelo por defecto que lo soporte; degradar con aviso si el usuario elige uno que no. | — | Una llamada de prueba devuelve un `tool_call` bien formado. |
| **1. Habilidades de lectura** | `consultar_*` end-to-end (loop tool-call → ejecutar → re-prompt → respuesta NL). Sin confirmación. | Bajo | "¿cuánto gasté en comida?" responde vía habilidad, no vía contexto front-load. |
| **2. Primera escritura + confirmación** | `crear_gasto` con la tarjeta de confirmación completa (el UX de aprobación). | Medio | Crear un gasto por chat, con confirmación, y verlo en el dashboard. |
| **3. Resto de escrituras** | `crear_ingreso`, `crear_gasto_anual`, `marcar_pagado/recibido`, `crear_categoria`. | Medio | Cada habilidad crea/actualiza correctamente, siempre con confirmación. |
| **4. Pulido** | `editar/eliminar` con doble confirmación, manejo de multi-acción, registro de auditoría opcional de cambios hechos por IA, mensajes de error robustos. | Alto | — |

> Cada fase puede ser una **tarea hija** en la base de Notion "Funcionalidades finanzas proyecto", trabajada con el skill `dev-tareas` y sus 3 compuertas.

---

## 7. Riesgos y decisiones abiertas

1. **Soporte de function calling en Ollama Cloud** — no todos los modelos lo manejan igual. La Fase 0 lo valida; si falla, plan B = mantener parsing estructurado (el modelo responde un JSON acordado y el cliente lo interpreta), menos elegante pero funciona.
2. **El LLM alucina argumentos** — mitigado por: validación en cliente + tarjeta de confirmación (el usuario ve y aprueba) + nunca ejecutar sin confirmar.
3. **Mapeo de categorías** — texto libre del usuario → categoría existente. Si no existe, ofrecer crearla (no inventarla en silencio).
4. **Cálculo de periodo** — reusar `calcularPeriodo()` siempre, mostrar el periodo resultante en la tarjeta.
5. **RLS pendiente** — estas habilidades escriben con el `db` del cliente; cuando se active RLS funcionarán sin cambios. Hasta entonces, mismo riesgo que el resto del proyecto.
6. **Costo de tokens** — pasar `tools` engorda el prompt; las habilidades de lectura reducen el front-load del contexto, compensando.

---

## 8. Criterio de "planificación hecha"
- ✅ Catálogo de habilidades acordado. **V1 de escritura = `crear_gasto` + `crear_ingreso` + `marcar_pagado/recibido`**; lectura completa; el resto (gasto anual, crear categoría, editar/eliminar) a fases posteriores.
- Mecanismo de confirmación (tarjeta human-in-the-loop) aprobado por William.
- Fases priorizadas. **Decisión de William: no crear tareas hijas en Notion por ahora** — queda solo este documento como plan; las tarjetas se crearán cuando se decida arrancar la implementación.
