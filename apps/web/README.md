# Finanzas Personales: app web (`apps/web/`)

Frontend de la aplicación en TypeScript estricto, React, Vite, Tailwind CSS 4 y componentes estilo shadcn/ui. Consume Supabase (Auth y PostgreSQL con RLS) a través de un único cliente, `src/lib/supabase.ts`.

## Requisitos

- Node.js con npm.
- Un proyecto de Supabase con su URL y su clave pública (`anon`).

## Comandos

```bash
npm install
cp .env.example .env.local   # completar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm run dev                  # servidor de desarrollo de Vite
npm test                     # pruebas de caracterización del núcleo
npm run lint                 # oxlint
npm run build                # tsc en modo estricto y build de producción
```

## Estructura de `src/`

- `components/ui/`: sistema de diseño. Primitivas reutilizables (botón, tarjeta, diálogo, tabla, avisos, etc.).
- `components/layout/`: estructura de la aplicación, navegación y tema.
- `features/`: pantallas (dashboard, fijos, tarjetas, deuda, anuales, analytics, ajustes, usuarios, sistema de diseño, auth).
- `lib/finanzas/`: lógica financiera pura y servicios de datos.
- `index.css`: tokens de diseño «Obsidian + Azul».

## Reglas del sistema de diseño

- Usa solo los tokens de `src/index.css`. No hay colores hardcodeados ni clases de paleta arbitrarias.
- Compón las pantallas desde `components/ui/`. Lo específico de una pantalla va en `features/<pantalla>/`.
- Los formularios se abren en un modal.
- No uses `window.confirm`. Usa las confirmaciones propias de `components/ui/`.
- La lógica financiera no va en la interfaz.

## Pruebas

`npm test` ejecuta `node --test` sobre los archivos de prueba listados en `package.json`. Las pruebas de caracterización viven junto al código (`*.test.ts`) en `src/lib/` y `src/features/`. Al añadir lógica financiera, añade su prueba en el mismo directorio y regístrala en el script `test`.
