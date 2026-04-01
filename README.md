# Finanzas Personales

Aplicación web para gestionar finanzas personales: ingresos, gastos (efectivo y tarjeta de crédito) y visualización de balance mensual por período.

## Descripción

Dashboard financiero que organiza gastos e ingresos por mes. Maneja automáticamente los ciclos de facturación de tarjetas de crédito: los gastos realizados después del día de corte se asignan al mes siguiente.

## Funcionalidades

- **Gastos e ingresos** — Registro con categoría, tipo (fijo/variable) y medio de pago
- **Filtros avanzados** — Filtrado por categoría, tipo (fijo/variable), estado de pago (pagado/no pagado) y estado de recepción (recibido/no recibido) en todas las secciones
- **Lógica de corte de tarjeta** — Gastos con tarjeta después del día de corte se cargan al período siguiente; se pide confirmación al usuario si se crea un nuevo mes automáticamente
- **Auto-duplicación de fijos** — Al iniciar un nuevo mes, los gastos e ingresos fijos del mes anterior se copian automáticamente como no pagados
- **Cuotas (cuotas)** — Seguimiento de pagos en cuotas con formato "actual/total" (ej: 1/6). Los gastos con cuotas se marcan automáticamente como fijos, se incrementan mes a mes y se eliminan al completarse
- **Autenticación** — Login con email/contraseña vía Supabase Auth. Los usuarios se crean desde el dashboard de Supabase
- **Dashboard visual** — Tarjetas resumen (ingresos, gastos, balance) y 3 gráficos: por categoría, tarjeta vs. efectivo, fijo vs. variable
- **Navegación por períodos** — Selector de mes para ver histórico y botón para crear períodos futuros manualmente

## Páginas

| Página | Descripción |
|---|---|
| **Login** | Inicio de sesión con email y contraseña (Supabase Auth) |
| **Dashboard** | Vista principal: resumen financiero, gráficos y tablas de ingresos y gastos del mes con filtros por categoría, tipo y estado de pago |
| **Tarjetas** | Gestión de tarjetas (nombre, día de corte) y vista de gastos con tarjeta del mes con filtros por categoría, tipo, tarjeta y estado de pago |
| **Config. Fijos** | Plantillas de gastos e ingresos fijos que se duplican cada nuevo mes |

## Stack tecnológico

- **Frontend:** HTML5, CSS3 (tema oscuro), JavaScript vanilla — sin frameworks ni bundler
- **Backend/Auth:** Supabase (PostgreSQL + Auth + SDK JS v2)
- **Gráficos:** Chart.js 4
- **Dependencias:** Todas vía CDN, sin instalación requerida

## Estructura del proyecto

```
├── index.html              # SPA — layout con 3 páginas y modales
├── login.html              # Página de login (email/contraseña)
├── css/styles.css          # Estilos (variables CSS, tema oscuro)
├── js/
│   ├── config.js           # Credenciales Supabase y constantes
│   ├── supabase.js         # Cliente Supabase
│   ├── login.js            # Lógica de autenticación
│   ├── utils.js            # Helpers: formateo, calcularPeriodo(), cuotas, toast
│   ├── periodos.js         # CRUD períodos, selector, caché, duplicación de fijos
│   ├── gastos.js           # CRUD gastos, formulario, tablas, cuotas
│   ├── ingresos.js         # CRUD ingresos, formulario, tablas
│   ├── graficos.js         # 3 gráficos Chart.js
│   ├── tarjetas-page.js    # Página de tarjetas: CRUD tarjetas + gastos tarjeta
│   ├── fijos-page.js       # Página de configuración de fijos (config_gastos_fijos)
│   └── dashboard.js        # Orquestador: init, auth guard, navegación, eventos
└── PLANIFICACION.md        # Arquitectura detallada, esquema SQL y roadmap
```

## Base de datos

7 tablas en Supabase: `periodos`, `gastos`, `ingresos`, `categorias_gasto`, `categorias_ingreso`, `tarjetas`, `config_gastos_fijos`.

Funciones RPC: `iniciar_nuevo_mes()`, `balance_mensual()`, `gastos_por_categoria()`.

Esquema completo y definiciones en `PLANIFICACION.md`.

## Cómo ejecutar

Abrir `index.html` en un navegador o servir con cualquier servidor estático:

```bash
npx serve .
# o usar la extensión Live Server de VS Code
```

No requiere instalación, build ni variables de entorno locales (las credenciales de Supabase están en `js/config.js`).

## Roadmap

- ✅ Fases 1–3: migración de base de datos, frontend base, CRUD completo
- 🔄 Fase 4: pulido de dashboard y gráficos
- 🔄 Fase 5: deploy en Vercel
- 🔄 Fase 6: autenticación con Supabase Auth (✅ login) y habilitación de RLS (⏳ pendiente)
