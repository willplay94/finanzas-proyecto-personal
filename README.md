# Finanzas Personales

Aplicación web de finanzas personales para llevar el control mensual de gastos e ingresos, tarjetas de crédito, cuotas, gastos anuales, deudas y suscripciones. La interfaz está en español y la moneda es el peso colombiano (COP). No incluye funciones de inteligencia artificial.

El repositorio contiene dos frontends que usan el mismo proyecto de Supabase (PostgreSQL, Auth y Row Level Security):

- **App nueva (`apps/web/`)**: TypeScript en modo estricto, React y Vite, con Tailwind CSS y componentes estilo shadcn/ui sobre los tokens «Obsidian + Azul».
- **App legacy (raíz)**: HTML, CSS y JavaScript vanilla, sin build. Se conserva en `index.html`, `login.html`, `pages/`, `js/` y `css/`.

## Características

- **Dashboard mensual**: resumen de ingresos, gastos y balance por período, con movimientos filtrables.
- **Períodos de facturación**: los gastos con tarjeta posteriores al día de corte se asignan al mes siguiente. El día de corte es 15 por defecto y se configura por tarjeta.
- **Elementos fijos**: gastos e ingresos fijos que se duplican al crear un nuevo mes.
- **Cuotas**: gastos en formato «actual/total» (por ejemplo `1/6`) que avanzan cada mes y se retiran al completarse.
- **Gastos anuales**: se distribuyen en los meses planificados y se registran como gasto real cuando llega su período.
- **Suscripciones y deuda**: progreso de cuotas activas y listado de suscripciones con su costo mensual total.
- **Tarjetas de crédito**: gestión de tarjetas y de sus gastos del mes.
- **Analytics**: tendencias históricas, tops de gastos, gastos recurrentes y hormiga, tasa de ahorro y compromiso futuro de cuotas. Todo se calcula en la aplicación.
- **Ajustes**: categorías y datos de la cuenta.
- **Usuarios** (solo administrador): alta, edición y desactivación de usuarios mediante la Edge Function `usuarios-admin`.
- **Sistema de diseño** (solo administrador, app nueva): catálogo vivo de componentes y tokens en la pantalla «Sistema de diseño».
- Modo oscuro y diseño responsive.

## Stack técnico

| Capa | App legacy (raíz) | App nueva (`apps/web/`) |
|---|---|---|
| Frontend | JavaScript vanilla, HTML y CSS, sin build | TypeScript estricto, React, Vite |
| Estilos | CSS propio con variables («Obsidian + Azul») | Tailwind CSS y shadcn/ui sobre los mismos tokens |
| Gráficos | Builders SVG propios (`js/charts-builders.js`) | Componentes propios en React |
| Base de datos | Supabase (PostgreSQL) con RLS | Mismo proyecto de Supabase |
| Autenticación | Supabase Auth (correo y contraseña) | Supabase Auth, sesión mediante el SDK |
| Backend serverless | Edge Function `usuarios-admin` (Deno/TypeScript) | La misma |

La app nueva usa un único cliente de Supabase (`apps/web/src/lib/supabase.ts`) y no usa ORM.

## Cómo ejecutar

### App legacy (raíz)

No requiere instalación ni build. Sirve la raíz del repositorio con cualquier servidor estático (por ejemplo, `npx serve .`) y abre `login.html` en el navegador. La configuración de Supabase de esta app está en `js/config.js`.

No hay página de registro: los usuarios se crean desde el panel de Supabase o desde la pantalla de usuarios, con una cuenta de administrador.

### App nueva (`apps/web/`)

```bash
cd apps/web
cp .env.example .env.local   # completar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm install
npm run dev                  # servidor de desarrollo de Vite
npm test                     # pruebas del núcleo financiero
npm run lint                 # oxlint
npm run build                # tsc en modo estricto y build de producción
```

`.env.example` es una plantilla sin valores reales. Las variables `VITE_…` se publican en el navegador, así que solo deben contener la URL del proyecto y la clave pública (`anon`).

## Estructura del repositorio

```
├── index.html, login.html               # App legacy: dashboard y acceso
├── pages/                               # App legacy: fijos, anuales, deuda, analytics, ajustes, usuarios
├── js/, css/                            # App legacy: módulos y estilos propios
├── supabase/functions/usuarios-admin/   # Edge Function de administración de usuarios
├── supabase/migrations/                 # Migraciones SQL versionadas
├── supabase/linea-base/                 # Esquema previo a la primera migración
├── supabase/README.md                   # Esquema, orden de migración y advertencias
└── apps/web/                            # App nueva (React + TypeScript + Vite)
```

## Lógica de negocio clave

- **`calcularPeriodo()`** decide a qué mes pertenece un gasto. Los gastos con tarjeta posteriores al día de corte pasan al mes siguiente. En la app nueva está en `apps/web/src/lib/finanzas/periodo.ts`; en la legacy, en `js/utils.js`.
- **Creación de un período**: se duplican los fijos configurados, se avanzan las cuotas, se retiran las completadas y se materializan los gastos anuales planificados.
- **Suscripciones**: no tienen tabla propia. Se identifican por categorías protegidas del sistema, que no se pueden editar ni eliminar.

## Seguridad

- Las tablas con datos de usuario tienen RLS habilitado y están aisladas por `auth.uid()`. El aislamiento entre usuarios lo garantiza la base de datos, no el cliente.
- La Edge Function `usuarios-admin` valida el JWT del llamador y comprueba en el servidor que sea administrador. La interfaz solo oculta los controles de administración.
- El frontend usa únicamente la clave pública (`anon`). La clave `service_role` solo debe existir en el servidor, como variable de entorno de la Edge Function.
- Los archivos `.env*` con valores reales son locales y no se versionan.

## Base de datos

El esquema vive en el proyecto de Supabase y el repositorio lo versiona en `supabase/`: la línea base (`supabase/linea-base/`) y las migraciones SQL (`supabase/migrations/`). Los tipos de TypeScript se generan desde el proyecto en `apps/web/src/lib/database.types.ts`. Cómo recrear el esquema en una base vacía y las advertencias de la CLI están en [`supabase/README.md`](supabase/README.md).

## Licencia

Consulta el archivo [LICENSE](LICENSE).
