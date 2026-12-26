# Supabase: esquema y migraciones

Esta carpeta versiona el esquema de la base de datos que usan las dos aplicaciones del repositorio. La Edge Function `usuarios-admin` vive en `functions/`.

## Estructura

- `migrations/`: 15 migraciones SQL en orden de versión (la marca de tiempo va en el nombre). Catorce son el SQL aplicado en el proyecto alojado, sin cambios, incluida la más reciente (`20261226000735_retirar_permiso_iniciar_nuevo_mes.sql`, aplicada allí el 2026-12-25 en hora local; la marca de tiempo va en UTC). La migración `20260809005041_fix_tarjetas_duplicadas_cascade_rename.sql` no es literal: se incluye saneada, con una nota y el índice único del original. Se omitieron cuatro sentencias de actualización de datos, que no son de esquema. Las migraciones `20260602045540` y `20260608175857` crean tablas de la IA ya desmontada; se conservan por fidelidad al historial y no implican reintroducirla.
- `linea-base/esquema-previo.sql`: tablas que ninguna migración crea (`gastos`, `ingresos`, `config_gastos_fijos` y `config_ingresos_fijos`), reconstruidas desde el catálogo actual, descontando lo que añaden las migraciones. Es la única diferencia deliberada con el catálogo: `user_id` de `config_gastos_fijos` y `config_ingresos_fijos` no lleva el valor por defecto del proyecto alojado. Está fuera de `migrations/` porque, dentro, quedaría como una versión pendiente frente al proyecto alojado, que ya la tiene.

## Recrear el esquema en una base vacía

Probado el 2026-12-25 en una base temporal PGlite 0.4.6 (PostgreSQL 17.5, en memoria, fuera del repositorio y sin conexión a Supabase): la línea base y las 15 migraciones se aplicaron sin error y coinciden con el catálogo del proyecto alojado en columnas, restricciones, índices, RLS, políticas, funciones y permisos, con la misma diferencia admitida: el valor por defecto de `user_id` en las dos tablas de configuración. Los controles de sensibilidad detectaron las 8 alteraciones deliberadas. Límites: los roles, el esquema `auth` y `auth.uid()` son simulados, así que los permisos se comparan solo dada esa simulación; no hay datos de usuarios reales; el proyecto alojado usa PostgreSQL 17.6; el aislamiento RLS con usuarios distintos y la CLI de Supabase no se probaron.

Requisitos de la base destino:

- Roles `anon` y `authenticated`, que nombran las migraciones. `service_role` solo hace falta para reproducir los permisos del proyecto alojado.
- Esquema `auth` con la tabla `auth.users` y la función `auth.uid()`, de las que dependen las políticas y las funciones.
- Privilegios por defecto del esquema `public`: comprobarlos antes de aplicar, porque las migraciones no los definen.

Orden:

1. Aplicar `linea-base/esquema-previo.sql`.
2. Aplicar las 15 migraciones en orden de versión.
3. Exponer la base solo cuando estén aplicadas todas, incluida `20260609004441_enable_rls_all_tables.sql`, que activa RLS en las tablas.

Esto es para bases nuevas. **No aplicar estos archivos al proyecto alojado**: ya tiene el esquema, y cualquier operación contra él requiere autorización específica.

## Herramientas de la CLI de Supabase

Lo que sigue es conocimiento general de la CLI, **no probado en este repositorio**.

`db reset` y `db start` levantan una base local, y `db diff` y `db pull` una base sombra, construidas solo con `migrations/`, sin la línea base. Por eso se espera que fallen en la primera migración, `20260312023309_add_periodo_columns_to_gastos_ingresos.sql`, que modifica `gastos`, tabla que crea la línea base. No está probado aquí.

> **Advertencia.** No uses `supabase migration fetch` para regenerar `migrations/`: reescribe los archivos desde el historial remoto y devuelve el contenido sin sanear de las migraciones, incluida la `20260809005041`. Tampoco uses `db pull`, `db diff` ni volcados del proyecto sin revisar el resultado: pueden incluir valores por defecto y datos del proyecto alojado. Sanea antes de cualquier `git add`.

## Cambios futuros

- Un cambio de esquema es una migración nueva, con marca de tiempo posterior a la última.
- No se editan las migraciones existentes ni la línea base.
- Aplicar una migración al proyecto alojado requiere autorización específica.

## Tipos generados

`apps/web/src/lib/database.types.ts` se genera desde el proyecto de Supabase, nunca a mano. Tras una migración nueva, vuelve a generarlo y revisa el diff.

En el proyecto alojado, `user_id` de `config_gastos_fijos` y `config_ingresos_fijos` tiene un valor por defecto, así que en los `Insert` de los tipos aparece como opcional. La línea base omite ese valor a propósito; en una base recreada desde este repositorio, `user_id` es obligatorio. El código siempre lo envía.

`iniciar_nuevo_mes` sigue en `database.types.ts` aunque `authenticated` ya no tiene EXECUTE sobre ella desde la migración `20261226000735`: es una restricción deliberada. En el repositorio ninguna app la llama, y una llamada con sesión de usuario recibe un error de permiso. Una función recreada con `DROP` seguido de `CREATE` queda ejecutable por `PUBLIC`, `anon` y `authenticated` (valor de fábrica de PostgreSQL más los privilegios por defecto de `public`), así que hay que retirar EXECUTE a los tres en la misma migración. `CREATE OR REPLACE` conserva los permisos. Tras cada migración, regenera los tipos y revisa el diff.
