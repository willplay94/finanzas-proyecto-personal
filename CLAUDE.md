# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Personal finance web app (Finanzas Personales) built with vanilla JavaScript, Supabase (PostgreSQL), and Chart.js. All UI text is in Spanish. No build tools, bundler, or package manager — files are served directly.

## Development

No build step required. Open `index.html` in a browser or serve with any static file server. All dependencies load via CDN (Supabase JS SDK v2, Chart.js 4, Google Fonts Inter).

There are no tests or linting configured.

## Architecture

**Single-page app** with modal-based forms. No framework or router.

### Module Responsibilities (js/)

- **config.js** — Supabase URL, anon key, hardcoded user ID (auth planned for Phase 6), default card cut day (15)
- **supabase.js** — Creates and exports the Supabase client (`db`)
- **utils.js** — Currency formatting, date helpers, and the critical `calcularPeriodo()` function
- **periodos.js** — Period (month) CRUD, caches periods in `periodosCache`, manages `periodoActual`
- **gastos.js** — Expense CRUD, form handling, table rendering. Splits expenses into fixed/variable and regular/credit-card sections. Filters by category, type (fijo/variable), and paid status (`recaudado_pagado`)
- **ingresos.js** — Income CRUD, form handling, table rendering. Filters by category, type (fijo/variable), and received status (`recaudado_pagado`)
- **graficos.js** — Three Chart.js charts (by category, card vs cash, fixed vs variable)
- **tarjetas-page.js** — Card management page: lists cards with their monthly expenses, CRUD for card config. Filters by category, type, card name, and paid status
- **fijos-page.js** — Fixed items config page: manages `config_gastos_fijos` and fixed income templates (separate from period-specific fixed expenses)
- **dashboard.js** — App orchestrator. Initializes app, loads caches in parallel, wires event listeners, calls render functions

### Initialization Flow

`DOMContentLoaded` → `inicializarApp()` in dashboard.js → parallel load of periods, categories, and cards → set `periodoActual` to most recent → render dashboard.

### Critical Business Logic: Period Calculation

`calcularPeriodo()` in utils.js determines which billing month an expense belongs to. Credit card expenses dated after the cut day (15th) are assigned to the **next** month. This is central to the entire app — all expense creation flows through it.

### Auto-Duplication of Fixed Items

When `asegurarPeriodoExiste()` creates a new period, it calls the `iniciar_nuevo_mes` RPC which duplicates all fixed ("Fijo") expenses and income from the previous month with `recaudado_pagado = false`.

### State Management

Module-level variables (`periodosCache`, `periodoActual`, `categoriasGasto`, `tarjetasCache`, `categoriasIngreso`) serve as in-memory cache. Supabase is the source of truth. Dashboard re-fetches on period change.

### Dashboard Layout Order

The dashboard displays sections in this order: summary cards → charts → **Ingresos del Mes** → **Gastos del Mes**. Each table section has client-side filters (category, type, paid/received status) that operate on the cached data.

### Filtering System

All filtering is client-side, operating on cached arrays (`gastosMesCache`, `ingresosMesCache`, `gastosTarjetaCache`). Each section has its own `aplicarFiltros*()` function triggered by `<select>` change events. Available filters:
- **Gastos (dashboard):** categoría, tipo (fijo/variable), pagado/no pagado
- **Ingresos (dashboard):** categoría, tipo (fijo/variable), recibido/no recibido
- **Tarjetas page:** categoría, tipo, nombre de tarjeta, pagado/no pagado
- Filters reset to "all" when the period changes via `poblarFiltros*()` functions.

## Database (Supabase)

**Tables:** `periodos`, `gastos`, `ingresos`, `categorias_gasto`, `categorias_ingreso`, `tarjetas`, `config_gastos_fijos`

**Key RPC functions:** `iniciar_nuevo_mes()`, `balance_mensual()`, `gastos_por_categoria()`

All queries filter by `CONFIG.USER_ID`. RLS is not yet enabled (planned Phase 6 with auth).

Full schema and RPC definitions are in `PLANIFICACION.md`.

## Supabase MCP

The project has a Supabase MCP server configured in `.mcp.json` for direct database operations (migrations, SQL, etc.).

## Development Roadmap

Phases 1-3 (backend migration, frontend base, CRUD) are mostly complete. Remaining: Phase 4 (dashboard/charts polish), Phase 5 (Docker/Nginx/VPS deployment), Phase 6 (Supabase Auth + RLS). Details in `PLANIFICACION.md`.
