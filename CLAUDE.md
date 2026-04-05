# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Personal finance web app (Finanzas Personales) built with vanilla JavaScript, Supabase (PostgreSQL), and Chart.js. All UI text is in Spanish. No build tools, bundler, or package manager — files are served directly.

## Development

No build step required. Open `index.html` in a browser or serve with any static file server. All dependencies load via CDN (Supabase JS SDK v2, Chart.js 4, Google Fonts Inter).

There are no tests or linting configured.

## Architecture

**Multi-page app** with sidebar navigation and modal-based forms. No framework or router. Pages share a common sidebar layout via `js/sidebar.js`.

### Module Responsibilities (js/)

- **config.js** — Supabase URL, anon key, `USER_ID` (null by default, set dynamically from auth session), default card cut day (15)
- **login.js** — Login page logic: session check, `signInWithPassword()`, error translation to Spanish
- **supabase.js** — Creates and exports the Supabase client (`db`)
- **utils.js** — Currency formatting, date helpers, `calcularPeriodo()`, and cuota helpers (`parsearCuotas()`, `renderizarCuotaBadge()`)
- **periodos.js** — Period (month) CRUD, caches periods in `periodosCache`, manages `periodoActual`. `duplicarFijosAlNuevoMes()` handles cuota auto-increment and completed cuota cleanup
- **gastos.js** — Expense CRUD, form handling, table rendering. Splits expenses into fixed/variable and regular/credit-card sections. Filters by category, type (fijo/variable), and paid status (`recaudado_pagado`). Validates cuotas format and forces `gasto_fijo_variable = 'Fijo'` when cuotas are present; auto-creates `config_gastos_fijos` record for new expenses with cuotas
- **ingresos.js** — Income CRUD, form handling, table rendering. Filters by category, type (fijo/variable), and received status (`recaudado_pagado`)
- **graficos.js** — Three Chart.js charts (by category, card vs cash, fixed vs variable)
- **tarjetas-page.js** — Card management page: lists cards with their monthly expenses, CRUD for card config. Filters by category, type, card name, and paid status
- **sidebar.js** — Shared sidebar logic: auth guard, user email display, dark mode toggle, sidebar navigation highlighting, and sidebar HTML generation via `getSidebarHTML()`
- **fijos-page.js** — Fixed items config page (`gastos-fijos.html`): manages `config_gastos_fijos` and fixed income templates (separate from period-specific fixed expenses)
- **dashboard.js** — App orchestrator. Initializes app, loads caches in parallel, wires event listeners, calls render functions

### Page Structure

- **`index.html`** — Dashboard (General + Tarjetas tabs), summary cards, charts, income/expense tables
- **`login.html`** — Login page
- **`pages/gastos-fijos.html`** — Fixed items configuration (gastos fijos + ingresos fijos CRUD)
- **`pages/analytics.html`** — Analytics (placeholder)
- **`pages/control-deuda.html`** — Debt control (placeholder)
- **`pages/settings.html`** — Settings (placeholder)

Root-level pages (`index.html`, `login.html`) and subpages (`pages/`) use relative paths differently for CSS/JS imports (`../css/` vs `css/`). `sidebar.js` handles this via `_getBasePath()` which detects if the current page is inside `pages/`. When adding new pages to `pages/`, use `../` prefixed paths for all shared assets.

All pages (except login) share: top bar (user email + logout), sidebar navigation, and dark mode toggle.

### Initialization Flow

`DOMContentLoaded` → `inicializarSidebar()` in sidebar.js (auth guard, user email, dark mode, nav highlighting) → inject sidebar HTML via `getSidebarHTML()` → page-specific initialization. For `index.html`: `inicializarApp()` in dashboard.js → parallel load of periods, categories, and cards → set `periodoActual` to most recent → render dashboard.

### Critical Business Logic: Period Calculation

`calcularPeriodo()` in utils.js determines which billing month an expense belongs to. Credit card expenses dated after the cut day (15th) are assigned to the **next** month. This is central to the entire app — all expense creation flows through it.

### Authentication

Login via Supabase Auth (`signInWithPassword`). `login.html` is the entry point — `login.js` checks for existing session and redirects to `index.html` if found. No registration page; users are created manually in Supabase Dashboard. Logout button in header calls `db.auth.signOut()`.

### Auto-Duplication of Fixed Items

When `asegurarPeriodoExiste()` creates a new period, `duplicarFijosAlNuevoMes()` in periodos.js duplicates all fixed ("Fijo") expenses and income from the previous month with `recaudado_pagado = false`.

### Cuotas (Installments)

Expenses can have installments in "actual/total" format (e.g., "1/6"). Key rules:
- Any expense with cuotas is **forced to "Fijo"** type — this ensures it enters the monthly duplication flow
- Creating a gasto with cuotas from the dashboard also auto-creates a `config_gastos_fijos` record
- When a new period is created, `duplicarFijosAlNuevoMes()` increments cuotas (1/6 → 2/6), updates the config record, and removes completed cuotas (where actual >= total) from `config_gastos_fijos`
- `parsearCuotas()` in utils.js parses the format; `renderizarCuotaBadge()` renders styled badges (blue for in-progress, green for complete)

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

## Database (Supabase)

**Tables:** `periodos`, `gastos`, `ingresos`, `categorias_gasto`, `categorias_ingreso`, `tarjetas`, `config_gastos_fijos`

**Key RPC functions:** `iniciar_nuevo_mes()`, `balance_mensual()`, `gastos_por_categoria()`

All queries filter by `CONFIG.USER_ID` (set dynamically from auth session). RLS is not yet enabled (pending).

Full schema and RPC definitions are in `PLANIFICACION.md`.

## Supabase MCP

The project has a Supabase MCP server configured in `.mcp.json` for direct database operations (migrations, SQL, etc.).

## Development Roadmap

Phases 1-3 (backend migration, frontend base, CRUD) are complete. Phase 6 auth is partially done (login implemented, RLS pending). Remaining: Phase 4 (dashboard/charts polish), Phase 5 (Vercel deployment), Phase 6 (RLS). Details in `PLANIFICACION.md`.
