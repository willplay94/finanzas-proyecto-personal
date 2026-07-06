# Finanzas Personales

Aplicación web de finanzas personales para llevar el control mensual de gastos e ingresos, tarjetas de crédito, cuotas (installments), gastos anuales, deudas y suscripciones — con un **asistente de IA conversacional** capaz de responder preguntas sobre tus datos y ejecutar acciones (crear gastos, marcar pagos) con confirmación humana.

Construida con **JavaScript vanilla** (sin frameworks, sin build) y **Supabase** (PostgreSQL + Auth + Edge Functions), con gráficos SVG propios. Toda la interfaz está en español y la moneda es el peso colombiano (COP).

## Características

- **Dashboard mensual** — resumen de ingresos, gastos y balance por período, con gráficos (por categoría, tarjeta vs efectivo, fijos vs variables) y tablas filtrables.
- **Períodos de facturación** — los gastos con tarjeta posteriores al día de corte (día 15) se asignan automáticamente al mes siguiente.
- **Gastos e ingresos fijos** — se duplican automáticamente al crear un nuevo mes.
- **Cuotas** — gastos en formato "actual/total" (ej: `1/6`) que se auto-incrementan cada mes y se eliminan al completarse. Barras de progreso en la página de control de deuda.
- **Gastos anuales** — un gasto anual (ej: seguro) se distribuye en meses específicos y se materializa como gasto real cuando llega el período.
- **Control de deuda y suscripciones** — progreso de cuotas activas y listado de suscripciones con costo mensual total.
- **Tarjetas de crédito** — gestión de tarjetas y sus gastos del mes.
- **Analytics** — tendencias históricas (hasta 24 meses), tops de gastos, gastos recurrentes y hormiga, tasa de ahorro y compromiso futuro de cuotas.
- **Asistente de IA** — chat con streaming en tiempo real, grounded en tus datos financieros reales, con habilidades de escritura (tool-calling) confirmadas por el usuario e historial de conversaciones persistente.
- **Uso de IA** — dashboard de consumo de tokens por modelo y por mes.
- **Gestión de usuarios** — panel de administración (solo admin) para crear/editar/desactivar usuarios vía Edge Function.
- **Modo oscuro**, diseño responsive con sidebar y menú hamburguesa en móvil.

## Stack técnico

| Capa | Tecnología |
|---|---|
| Frontend | JavaScript vanilla (ES6+), HTML, CSS. Sin framework, sin bundler, sin npm |
| Base de datos | Supabase (PostgreSQL) con **Row Level Security** en todas las tablas |
| Autenticación | Supabase Auth (email + contraseña) |
| Backend serverless | Supabase Edge Functions (Deno/TypeScript) |
| IA | Ollama Cloud (vía Edge Functions) |
| Gráficos | Builders SVG propios (`window.PChart` en `js/charts-builders.js`) |
| Dependencias | Todas por CDN: Supabase JS SDK v2, Google Fonts Inter |

## Cómo ejecutar

No hay build ni instalación de dependencias. Basta con servir los archivos estáticos:

```bash
# Opción 1: script incluido (puerto 8123)
python server.py

# Opción 2: cualquier servidor estático
npx serve .
```

Luego abrir `http://localhost:8123/login.html`. No hay página de registro: los usuarios se crean desde el Supabase Dashboard o desde el panel de usuarios (admin).

### Configuración

- `js/config.js` — URL del proyecto Supabase, anon key y día de corte de tarjeta (15 por defecto).
- Las Edge Functions requieren el secret `OLLAMA_API_KEY` configurado en Supabase.
- `.mcp.json` — servidor MCP de Supabase para operaciones directas de base de datos (migraciones, SQL, deploy de funciones).

### Deploy de Edge Functions

```bash
supabase functions deploy ai-assistant
supabase functions deploy ai-analytics
supabase functions deploy usuarios-admin
```

## Estructura del proyecto

```
├── index.html              # Dashboard principal (tabs General / Tarjetas)
├── login.html              # Página de login
├── server.py               # Servidor estático de desarrollo (puerto 8123)
├── pages/
│   ├── gastos-fijos.html   # Configuración de gastos/ingresos fijos
│   ├── gastos-anuales.html # Planificador de gastos anuales
│   ├── control-deuda.html  # Control de deuda (cuotas) y suscripciones
│   ├── analytics.html      # Analytics: tendencias, tops, análisis con IA
│   ├── asistente.html      # Asistente de IA conversacional
│   ├── uso-ia.html         # Dashboard de consumo de tokens de IA
│   ├── settings.html       # Categorías + sección "Mi cuenta"
│   └── usuarios.html       # Gestión de usuarios (solo admin)
├── css/                    # styles.css (global) + hojas por página
├── js/                     # Módulos del frontend (ver tabla abajo)
└── supabase/functions/
    ├── ai-assistant/       # Chat con IA (streaming NDJSON + tool-calling)
    ├── ai-analytics/       # Textos de análisis (insights/recomendaciones/resumen)
    └── usuarios-admin/     # Admin API de usuarios (valida email de admin)
```

### Módulos JavaScript (`js/`)

| Módulo | Responsabilidad |
|---|---|
| `config.js` | URL/anon key de Supabase, `USER_ID` (se asigna desde la sesión), día de corte |
| `supabase.js` | Crea y exporta el cliente Supabase (`db`) |
| `login.js` | Lógica de login: chequeo de sesión, `signInWithPassword`, errores en español |
| `sidebar.js` | Sidebar compartido: guard de autenticación, modo oscuro, navegación, hamburguesa móvil |
| `utils.js` | Formato de moneda, fechas, `calcularPeriodo()`, helpers de cuotas |
| `periodos.js` | CRUD de períodos, cache, duplicación de fijos al nuevo mes |
| `gastos.js` / `ingresos.js` | CRUD, formularios, tablas y filtros de gastos/ingresos |
| `graficos.js` | Gráficos del dashboard (renderizados con `PChart`) |
| `dashboard.js` | Orquestador: inicializa la app, carga caches en paralelo, wirea eventos |
| `tarjetas-page.js` | Gestión de tarjetas y sus gastos del mes |
| `fijos-page.js` | Configuración de fijos (`config_gastos_fijos` / `config_ingresos_fijos`) |
| `gastos-anuales.js` | Gastos anuales y su distribución por mes |
| `control-deuda.js` | Progreso de cuotas y listado de suscripciones |
| `categorias-page.js` | CRUD de categorías; protege categorías del sistema |
| `mi-cuenta.js` | Sección "Mi cuenta": editar nombre y cambiar contraseña |
| `usuarios-page.js` | Panel admin de usuarios (llama a la Edge Function `usuarios-admin`) |
| `asistente.js` | Chat del asistente: streaming, tool-calling con confirmación, historial |
| `asistente-skills.js` | Catálogo `SKILLS` de acciones de escritura del asistente |
| `analytics.js` | Página de analytics: KPIs, tendencias, tops y tabs (Tendencias / Gastos) |
| `datos-graficos.js` | Capa de datos pura (sin DOM) para los gráficos de analytics |
| `datos-ia.js` | Capa de datos pura para consumo de tokens (`ia_uso_tokens`) |
| `charts-builders.js` | Builders SVG propios (`window.PChart`) para analytics |
| `chart-tooltip.js` | Tooltips dinámicos para los gráficos SVG |
| `uso-ia-page.js` | Página "Uso de IA": totales, tablas y gráficos de tokens |

## Arquitectura

Aplicación **multi-página** con navegación por sidebar y formularios en modales. Cada página carga sus `<script>` en orden; los módulos comparten scope global (no hay imports ES). El estado se cachea en variables de módulo (`periodosCache`, `categoriasGasto`, etc.); **Supabase es la fuente de verdad** y todos los filtros son client-side sobre esas caches.

### Lógica de negocio clave

- **`calcularPeriodo()`** (`utils.js`) decide a qué mes de facturación pertenece un gasto. Los gastos con tarjeta posteriores al día de corte van al mes **siguiente**. Toda creación de gastos pasa por aquí.
- **Duplicación de fijos**: al crear un período nuevo, `duplicarFijosAlNuevoMes()` copia los gastos/ingresos fijos del mes anterior con estado "no pagado", incrementa las cuotas (`1/6 → 2/6`), elimina las cuotas completadas y materializa los gastos anuales planificados para ese mes.
- **Cuotas fuerzan tipo "Fijo"**: cualquier gasto con cuotas se marca como fijo para que entre al flujo de duplicación mensual.
- **Suscripciones**: no hay tabla propia — es cualquier gasto fijo cuya categoría se llame `suscripciones`/`suscripción`. Por eso esa categoría (y "Gasto anual") están protegidas como categorías del sistema.

## Asistente de IA

Arquitectura de dos capas:

1. **Frontend** (`asistente.js`): mantiene el historial en memoria, envía `POST /functions/v1/ai-assistant` con el JWT del usuario y consume la respuesta como stream NDJSON — muestra el razonamiento en vivo ("Razonando: …") y renderiza el contenido con un mini-renderer de Markdown. El historial se persiste en `chat_conversaciones`/`chat_mensajes`.
2. **Edge Function** (`ai-assistant`): verifica el JWT, arma el contexto financiero del usuario (últimos 3 períodos con totales, categorías, cuotas, pendientes, tarjetas) y lo inyecta en el system prompt junto con la personalidad del asesor. Llama a Ollama Cloud con `stream: true` y reenvía el stream intacto al cliente mientras registra el conteo de tokens en `ia_uso_tokens`.

**Habilidades de escritura (tool-calling)**: el asistente puede crear gastos/ingresos/gastos anuales y marcar pagos/cobros. Cada acción muestra una **tarjeta de confirmación** — nada se escribe sin aprobación del usuario. Las consultas de lectura se responden directamente desde el contexto inyectado (no hay tools de lectura).

La Edge Function `ai-analytics` es la variante no conversacional: una llamada → un texto Markdown (insights, recomendaciones de ahorro o resumen del mes) a partir de agregados calculados en el frontend. Está desplegada pero actualmente sin conectar a la interfaz (el tab de IA de Analytics se retiró en v3.7).

## Base de datos

13 tablas: `periodos`, `gastos`, `ingresos`, `categorias_gasto`, `categorias_ingreso`, `tarjetas`, `config_gastos_fijos`, `config_ingresos_fijos`, `gastos_anuales`, `gastos_anuales_plan`, `chat_conversaciones`, `chat_mensajes`, `ia_uso_tokens`.

RPCs principales: `iniciar_nuevo_mes()`, `balance_mensual()`, `gastos_por_categoria()` (todas `SECURITY DEFINER` con guard contra llamadas cross-user).

### Seguridad

- **RLS habilitado en todas las tablas**: cada fila está aislada por usuario con políticas `auth.uid() = user_id` (y una política por join para `gastos_anuales_plan`). El aislamiento lo garantiza la base de datos, no el cliente.
- Las Edge Functions se ejecutan con el JWT del usuario, por lo que respetan RLS sin código adicional.
- `usuarios-admin` valida además que el llamador sea el email de administrador, tanto en el frontend (primera barrera) como en el servidor.

El esquema completo y las definiciones de RPCs están en `PLANIFICACION.md`.

## Documentación adicional

| Archivo | Contenido |
|---|---|
| `PLANIFICACION.md` | Plan de desarrollo por fases, esquema SQL completo y RPCs |
| `CLAUDE.md` / `AGENTS.md` | Guía de arquitectura para asistentes de código |
| `PLAN_ASISTENTE_HABILIDADES.md` | Diseño de las habilidades de escritura del asistente |
| `PLAN_AUTH_RLS.md` | Plan de autenticación y Row Level Security |

## Estado del proyecto

Completado: migración a Supabase, CRUD completo, login + RLS, asistente de IA con habilidades de escritura e historial, tracking de tokens, analytics con IA, gestión de usuarios. Pendiente: deployment (Vercel) y flujo de registro self-service. Detalle en `PLANIFICACION.md`.
