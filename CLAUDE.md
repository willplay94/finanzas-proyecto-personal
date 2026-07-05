# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Personal finance web app (Finanzas Personales) built with vanilla JavaScript, Supabase (PostgreSQL + Edge Functions), and Chart.js. All UI text is in Spanish. No build tools, bundler, or package manager — files are served directly. Includes a conversational AI assistant powered by Ollama Cloud through a Supabase Edge Function.

## Development

No build step required. Open `index.html` in a browser or serve with any static file server. All dependencies load via CDN (Supabase JS SDK v2, Chart.js 4, Google Fonts Inter).

There are no tests or linting configured.

The Edge Function lives in `supabase/functions/ai-assistant/` and is deployed via the Supabase MCP (`deploy_edge_function`) or `supabase functions deploy ai-assistant`.

## Architecture

**Multi-page app** with sidebar navigation and modal-based forms. No framework or router. Pages share a common sidebar layout via `js/sidebar.js`.

### Module Responsibilities (js/)

- **config.js** — Supabase URL, anon key, `USER_ID` (null by default, set dynamically from auth session), default card cut day (15)
- **login.js** — Login page logic: session check, `signInWithPassword()`, error translation to Spanish
- **supabase.js** — Creates and exports the Supabase client (`db`)
- **utils.js** — Currency formatting, date helpers, `calcularPeriodo()`, and cuota helpers (`parsearCuotas()`, `renderizarCuotaBadge()`)
- **periodos.js** — Period (month) CRUD, caches periods in `periodosCache`, manages `periodoActual`. `duplicarFijosAlNuevoMes()` handles cuota auto-increment, completed cuota cleanup, and materialization of `gastos_anuales_plan` rows for the new month
- **gastos.js** — Expense CRUD, form handling, table rendering. Splits expenses into fixed/variable and regular/credit-card sections. Filters by category, type (fijo/variable), and paid status (`recaudado_pagado`). Validates cuotas format and forces `gasto_fijo_variable = 'Fijo'` when cuotas are present; auto-creates `config_gastos_fijos` record for new expenses with cuotas
- **ingresos.js** — Income CRUD, form handling, table rendering. Filters by category, type (fijo/variable), and received status (`recaudado_pagado`)
- **graficos.js** — Three Chart.js charts (by category, card vs cash, fixed vs variable)
- **tarjetas-page.js** — Card management page: lists cards with their monthly expenses, CRUD for card config. Filters by category, type, card name, and paid status
- **sidebar.js** — Shared sidebar logic: auth guard, user email display, dark mode toggle, sidebar navigation highlighting, mobile hamburger toggle, and sidebar HTML generation via `getSidebarHTML()`
- **fijos-page.js** — Fixed items config page (`gastos-fijos.html`): manages `config_gastos_fijos` (with `prioridad`) and `config_ingresos_fijos`. Also renders pending `gastos_anuales_plan` rows that have not yet been materialized into the active period
- **gastos-anuales.js** — Annual-expense planner page (`gastos-anuales.html`): CRUD for `gastos_anuales` and per-month distribution in `gastos_anuales_plan`. Auto-creates the system category "Gasto anual"
- **control-deuda.js** — Debt + subscriptions control page (`control-deuda.html`): reads `config_gastos_fijos`, shows progress bars per active cuota and a list of subscriptions (any fixed expense whose category name matches `suscripciones`/`suscripción`). Renders aggregate totals (deuda pendiente, costo mensual de suscripciones)
- **categorias-page.js** — Categories management page (`settings.html`): CRUD for `categorias_gasto` and `categorias_ingreso`. Tracks usage counts and protects "system categories" (`gasto anual`, `suscripciones`, …) from edit/delete because other features depend on the exact name
- **asistente.js** — AI assistant page (`asistente.html`): chat UI, model selector, dynamic suggestion chips, NDJSON streaming consumer, **tool-calling loop** (write skills with a human-in-the-loop confirmation card), skills panel, and **persistent chat history** (`chat_conversaciones`/`chat_mensajes`) with a history drawer. See "AI Assistant" section below
- **asistente-skills.js** — `SKILLS` catalog of the assistant's write actions (`crear_gasto`, `crear_ingreso`, `crear_gasto_anual`, `marcar_pagado`, `marcar_recibido`), serialized to Ollama `tools` via `getToolSchemas()`. Reuses app business rules (`calcularPeriodo`, RPC `iniciar_nuevo_mes`, "Gasto anual" category). Read/consult skills were intentionally removed — queries are answered from the injected context
- **uso-ia-page.js** — "Uso de IA" page (`uso-ia.html`): reads `ia_uso_tokens` and renders totals, a 5h/7d window proxy, per-model and per-month tables, and three Chart.js charts (tokens per month in vs out, tokens per model, interactions per model)
- **dashboard.js** — App orchestrator. Initializes app, loads caches in parallel, wires event listeners, calls render functions

### Page Structure

- **`index.html`** — Dashboard (General + Tarjetas tabs), summary cards, charts, income/expense tables
- **`login.html`** — Login page
- **`pages/gastos-fijos.html`** — Fixed items configuration (gastos fijos + ingresos fijos CRUD, plus pending annual-plan rows)
- **`pages/gastos-anuales.html`** — Annual expenses with per-month distribution
- **`pages/control-deuda.html`** — Debt and subscriptions control (cuotas progress + suscripciones list)
- **`pages/asistente.html`** — Conversational AI assistant (write skills / tool-calling + chat history)
- **`pages/uso-ia.html`** — AI token-usage dashboard (per-model and per-month totals + Chart.js charts)
- **`pages/settings.html`** — Categories management (gastos + ingresos)
- **`pages/analytics.html`** — Analytics (placeholder)

Root-level pages (`index.html`, `login.html`) and subpages (`pages/`) use relative paths differently for CSS/JS imports (`../css/` vs `css/`). `sidebar.js` handles this via `_getBasePath()` which detects if the current page is inside `pages/`. When adding new pages to `pages/`, use `../` prefixed paths for all shared assets.

All pages (except login) share: top bar (user email + logout + hamburger), sidebar navigation, and dark mode toggle.

### Initialization Flow

`DOMContentLoaded` → `inicializarSidebar()` in sidebar.js (auth guard, user email, dark mode, nav highlighting, mobile hamburger) → inject sidebar HTML via `getSidebarHTML()` → page-specific initialization. For `index.html`: `inicializarApp()` in dashboard.js → parallel load of periods, categories, and cards → set `periodoActual` to most recent → render dashboard.

### Critical Business Logic: Period Calculation

`calcularPeriodo()` in utils.js determines which billing month an expense belongs to. Credit card expenses dated after the cut day (15th) are assigned to the **next** month. This is central to the entire app — all expense creation flows through it.

### Authentication

Login via Supabase Auth (`signInWithPassword`). `login.html` is the entry point — `login.js` checks for existing session and redirects to `index.html` if found. No registration page; users are created manually in Supabase Dashboard. Logout button in header calls `db.auth.signOut()`. The Edge Function authenticates the caller by forwarding the JWT to Supabase via `auth.getUser()`. **Row Level Security is enabled** (see Database), so per-user data isolation is enforced by the database, not just the client.

### Auto-Duplication of Fixed Items

When `asegurarPeriodoExiste()` creates a new period, `duplicarFijosAlNuevoMes()` in periodos.js duplicates all fixed ("Fijo") expenses and income from the previous month with `recaudado_pagado = false`, increments cuotas, and materializes any `gastos_anuales_plan` rows scheduled for that month into real `gastos` rows.

### Cuotas (Installments)

Expenses can have installments in "actual/total" format (e.g., "1/6"). Key rules:
- Any expense with cuotas is **forced to "Fijo"** type — this ensures it enters the monthly duplication flow
- Creating a gasto with cuotas from the dashboard also auto-creates a `config_gastos_fijos` record
- When a new period is created, `duplicarFijosAlNuevoMes()` increments cuotas (1/6 → 2/6), updates the config record, and removes completed cuotas (where actual >= total) from `config_gastos_fijos`
- `parsearCuotas()` in utils.js parses the format; `renderizarCuotaBadge()` renders styled badges (blue for in-progress, green for complete)

### Annual Expenses ("Gasto anual")

`gastos_anuales` stores a yearly expense (e.g. seguro anual). `gastos_anuales_plan` distributes its total across specific (mes_periodo, anio_periodo) rows. When a period is created, the plan rows for that month are converted into normal `gastos` rows linked back via `gasto_anual_id`. The `fijos-page.js` "pending" section lists plan rows whose target period has not yet been materialized.

### Subscriptions

There is no separate "subscriptions" table. A subscription is any `config_gastos_fijos` row whose `tipo_de_gasto` (case-insensitive) is `suscripciones`/`suscripción`/`subscripciones`. `control-deuda.js` filters by that name. The category name is therefore protected as a "system category" in `categorias-page.js`.

### State Management

Module-level variables (`periodosCache`, `periodoActual`, `categoriasGasto`, `tarjetasCache`, `categoriasIngreso`) serve as in-memory cache. Supabase is the source of truth. Dashboard re-fetches on period change.

### Dashboard Layout Order

The dashboard (`index.html`) has a sidebar-based layout with a content toolbar (period selector, General/Tarjetas tabs, search bar). The General tab displays: 3 summary cards (Total Ingresos, Total Gastos, Balance) → charts → **Ingresos del Mes** → **Gastos del Mes**. The Tarjetas tab shows card management. Each table section has client-side filters (category, type, paid/received status) that operate on the cached data.

### Filtering System

All filtering is client-side, operating on cached arrays (`gastosMesCache`, `ingresosMesCache`, `gastosTarjetaCache`). Each section has its own `aplicarFiltros*()` function triggered by `<select>` change events. Available filters:
- **Gastos (dashboard):** categoría, tipo (fijo/variable), pagado/no pagado
- **Ingresos (dashboard):** categoría, tipo (fijo/variable), recibido/no recibido
- **Tarjetas page:** categoría, tipo, nombre de tarjeta, pagado/no pagado
- Filters reset to "all" when the period changes via `poblarFiltros*()` functions.

## AI Assistant (Asistente conversacional)

Two-tier architecture: a thin frontend in `js/asistente.js` and a Supabase Edge Function in `supabase/functions/ai-assistant/index.ts` that talks to Ollama Cloud.

### Frontend (`asistente.js`)
- Maintains an in-memory `historial` array of `{role, content}` messages
- On send: pushes the user message, calls `POST {SUPABASE_URL}/functions/v1/ai-assistant` with `{ messages, model }` and the user's JWT in `Authorization`
- Reads the response as a streaming `ReadableStream`, parsing **NDJSON** line-by-line. For each chunk it pulls `chunk.message.thinking` (shown as the live "Razonando: …" label) and `chunk.message.content` (appended to the assistant bubble and re-rendered through a tiny inline Markdown renderer)
- Suggestion chips are computed dynamically from the latest period (top category, count of active cuotas)
- Model selection is persisted in `localStorage` under `ai-modelo-asistente`; current valid set is in `VALID_MODELS` in the Edge Function

### Edge Function (`ai-assistant/index.ts`)
- Verifies the JWT with `supabase.auth.getUser()`. Reads `OLLAMA_API_KEY` from env
- Validates the requested model against the `VALID_MODELS` whitelist (defaults to `kimi-k2.6:cloud` if unknown)
- Calls `buildFinancialContext(userId)`: queries the last 3 periods plus all related `gastos`, `ingresos`, `config_gastos_fijos`, `config_ingresos_fijos`, and active `tarjetas`. Returns a compact JSON with per-period totals, gastos por categoría, fijos vs variables, con tarjeta vs efectivo, pendientes, cuotas activas, y la lista de tarjetas
- Forwards the client-provided `tools` (the `SKILLS` catalog) so the model can call write actions. Sends to `POST https://ollama.com/api/chat` with `stream: true`, `temperature: 0.3`, the system prompt + serialized context as the `system` message, and the last 30 user/assistant turns (enough to keep tool-call/tool-result pairs together)
- The upstream NDJSON stream is passed to the client through a **pass-through `TransformStream` (`usageTap`)**: it forwards every byte unchanged (real-time streaming preserved) while reading the final chunk's `prompt_eval_count`/`eval_count` and logging counts + model to `ia_uso_tokens` via `EdgeRuntime.waitUntil` (no message content stored)

### Personality / system prompt
Defined as the `SYSTEM_PROMPT` constant at the top of the Edge Function. To change tone or rules edit that string and redeploy. Current shape:
- Role: "asesor financiero personal profesional, servicial y amable"
- Language: Spanish (neutral)
- Numbers: must come **only** from the injected context — never invented; if the question can't be answered with the context the model must say so
- Currency format: Colombian pesos (COP), `$1.234.567`
- Skills: use the write tools for create/mark actions (asking for missing data first, never inventing); answer read questions directly from the context (no read tools)
- Markdown: bold for key figures, dash lists for enumerations, tables for comparisons
- Length: 4–8 sentences unless more detail is requested

The personality is reinforced structurally by `temperature: 0.3` (low randomness) and by the fact that the user's real financial data is shoved into the same `system` message right after the prompt — the model is grounded on facts, not asked to recall them.

## Database (Supabase)

**Tables:** `periodos`, `gastos`, `ingresos`, `categorias_gasto`, `categorias_ingreso`, `tarjetas`, `config_gastos_fijos`, `config_ingresos_fijos`, `gastos_anuales`, `gastos_anuales_plan`, `chat_conversaciones`, `chat_mensajes`, `ia_uso_tokens` (13 total)

**Notable columns:**
- `config_gastos_fijos.prioridad` — `Alta` / `Media` / `Baja`, rendered as a colored badge
- `gastos.gasto_anual_id` — FK to `gastos_anuales` for materialized annual-plan rows
- `ia_uso_tokens` — per-call AI token log (`modelo`, `tokens_input`, `tokens_output`, `tokens_total` generated, `fuente`); written by the Edge Function, read by the "Uso de IA" page
- `chat_conversaciones` / `chat_mensajes` — persistent assistant chat history (FK cascade), pruned to the 50 most recent conversations

**Key RPC functions:** `iniciar_nuevo_mes()`, `balance_mensual()`, `gastos_por_categoria()`

**Row Level Security is ENABLED** on all 13 tables. Each row is scoped to its owner via a `FOR ALL TO authenticated` policy using `((select auth.uid()) = user_id)`; `gastos_anuales_plan` (which has no `user_id`) uses a join policy through `gastos_anuales`. The three RPC functions are `SECURITY DEFINER` and guard against cross-user calls (`IF auth.uid() IS NULL OR p_user_id <> auth.uid() THEN RAISE EXCEPTION`), with `SET search_path = public` and `EXECUTE` revoked from `anon`/`public` (granted to `authenticated`). The frontend still sets `CONFIG.USER_ID` from the session and its `.eq('user_id', …)` filters now act as a redundant second layer — data isolation is enforced by the database. The Edge Function runs as the user's JWT, so it respects RLS without code changes.

Full schema and RPC definitions are in `PLANIFICACION.md`.

## Supabase MCP

The project has a Supabase MCP server configured in `.mcp.json` for direct database operations (migrations, SQL, edge function deploy, etc.).

## Development Roadmap

Phases 1-3 (backend migration, frontend base, CRUD) are complete. Phase 6 auth: login implemented and **RLS enabled on all tables**. Recently added: AI assistant + Ollama Edge Function with **write skills (tool-calling)** and persistent **chat history**, **AI token-usage tracking** ("Uso de IA" page), annual expenses, debt/subscriptions control, categories management. Remaining: Phase 4 (dashboard/charts polish), Phase 5 (Vercel deployment), AI analytics/predictions on the Analytics page, and a self-service registration flow ("Ingresar nuevo usuario"). Details in `PLANIFICACION.md`.
