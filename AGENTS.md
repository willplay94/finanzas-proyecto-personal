# AGENTS.md

Guidance for AI agents working in this repo. Read `CLAUDE.md` for full architecture and business-logic docs — this file only captures high-signal operational facts not obvious from filenames.

## Stack & run

- Vanilla JS multi-page app. **No build, no bundler, no package manager, no tests, no linter.** Do not invent `npm run …` commands. To run, open `index.html` or serve the root with any static file server.
- All deps via CDN: Supabase JS SDK v2, Chart.js 4, Google Fonts Inter. Loaded directly in each HTML file.
- Supabase Edge Functions are Deno + TypeScript in `supabase/functions/`. Deploy via the Supabase MCP (`deploy_edge_function`) or `supabase functions deploy <name>`. Two functions: `ai-assistant` (streaming chat, tool-calling) and `ai-analytics` (one-shot insights/recomendaciones/resumen).

## Source-of-truth docs (read these before editing)

- `CLAUDE.md` — architecture, module responsibilities, business rules, DB schema overview. Authoritative for "how the app is wired".
- `PLANIFICACION.md` — full DB schema, RPC definitions, original design. Trust this over `README.md`.
- `PLAN_AUTH_RLS.md` — auth/RLS implementation notes.
- `PLAN_ASISTENTE_HABILIDADES.md` — design doc for the assistant's write-skills (now implemented; the doc is historical).
- **`README.md` is stale** — it's the Supabase CLI's README, not this project's. Do not follow it.

## Critical conventions (breaking these silently corrupts data)

- **All UI text is Spanish (neutral, Colombia).** Currency is COP formatted as `$1.234.567` (no decimals). `formatearMoneda()` in `js/utils.js` is the canonical formatter.
- **`calcularPeriodo()` in `js/utils.js`** assigns credit-card expenses dated after the cut day (default 15) to the *next* month. Every expense-creation path must go through it. Do not roll your own date→period logic.
- **Cuotas format is `"actual/total"`** (e.g. `"1/6"`), parsed by `parsearCuotas()`. Any expense with cuotas is **forced to `gasto_fijo_variable = 'Fijo'`** and must also create a `config_gastos_fijos` row. When a new period is created, cuotas auto-increment and completed ones (actual >= total) are removed from `config_gastos_fijos`.
- **System category names are load-bearing.** `Gasto anual`, `suscripciones`/`suscripción`/`subscripciones` (case-insensitive) must not be renamed or deleted — features match on the exact string. `categorias-page.js` protects them; preserve that protection.
- **RLS is enabled on all 13 tables.** Per-user isolation is enforced by the DB (`auth.uid() = user_id`). Frontend `.eq('user_id', …)` filters are a redundant second layer, not the primary control. Never write queries that bypass the user scope.
- **The three RPCs (`iniciar_nuevo_mes`, `balance_mensual`, `gastos_por_categoria`) are `SECURITY DEFINER`** and guard against cross-user calls. Keep `SET search_path = public`.

## Two path roots (easy to get wrong)

- Root pages (`index.html`, `login.html`) reference `css/…`, `js/…`.
- Pages under `pages/` reference `../css/…`, `../js/…`.
- `sidebar.js` detects location via `_getBasePath()`. When adding a page to `pages/`, use the `../` prefix for all shared assets.

## AI assistant — two-tier, don't conflate

- **Frontend `js/asistente.js` + `js/asistente-skills.js`** holds the `SKILLS` catalog and is the single source of truth for the `tools` array sent to the model. Skills reuse app business rules (`calcularPeriodo`, `iniciar_nuevo_mes` RPC, "Gasto anual" category) but keep their own caches — the assistant page does **not** load the dashboard stack.
- **Edge Function `ai-assistant/index.ts`** injects the user's financial context (last 3 periods) into the `system` message, forwards client-provided `tools`, and streams NDJSON through a pass-through `usageTap` that logs token counts to `ia_uso_tokens` without storing message content.
- `SYSTEM_PROMPT` and `VALID_MODELS` live at the top of the Edge Function. Changing tone/models requires editing there and **redeploying**. The same `VALID_MODELS` set is duplicated in `ai-analytics/index.ts` — keep them in sync.
- Write actions are **human-in-the-loop**: the model proposes a tool call, the UI shows a confirmation card, nothing is written until the user confirms.

## Env / secrets

- Supabase URL + anon key are committed in `js/config.js` (public anon key; safe due to RLS). `OLLAMA_API_KEY` is server-side only (Edge Function env), never in client code.
- `.mcp.json` (Supabase MCP) is gitignored and points at `https://mcp.supabase.com/mcp`.

## OpenCode agent config

- Project subagents live in `.opencode/agents/` (`backend`, `frontend`, `review`, `security`) — all Spanish, `mode: subagent`, model `ollama/glm-5.2`. Invoke with `@backend`, `@security`, etc.

## Verification

- No automated checks. After JS/Edge-Function changes, manually: log in → open dashboard → switch period → verify summary cards, charts, and tables render → for assistant changes, test a write-skill flow end-to-end (confirm card → row appears in its table).
- For Edge Function changes, redeploy and hit the function from the assistant/analytics page with the auth session active.

## Git

- Default branch `dev`. Remote: `github.com/willplay94/finanzas-proyecto-personal`. No documented PR/branch policy — keep commits on `dev` unless told otherwise.