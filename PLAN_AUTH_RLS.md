# Plan: Supabase Auth + Row Level Security (RLS)

## Contexto

La app tiene las credenciales de Supabase expuestas en el código fuente y en GitHub. Sin RLS habilitado, cualquiera con la anon key puede leer, modificar y eliminar todos los datos. Antes de hacer deploy a Vercel, es necesario implementar autenticación y RLS para proteger la base de datos. Todas las tablas ya tienen columna `user_id` (FK → auth.users) y las queries ya filtran por `CONFIG.USER_ID` (hardcoded).

## Hallazgos clave

- **25 ocurrencias** de `CONFIG.USER_ID` en 7 archivos JS
- **8 tablas** necesitan RLS (las 7 documentadas + `config_ingresos_fijos` que se usa en periodos.js y fijos-page.js)
- El RPC `balance_mensual` se llama con `p_user_id` explícito (dashboard.js:163)
- El RPC `iniciar_nuevo_mes` NO se usa desde el frontend (la duplicación se hace en JS)
- La app se inicializa en dashboard.js:272: `DOMContentLoaded → inicializarApp()`
- No existe ningún flujo de auth, login, ni sesión actualmente

---

## Paso 1: Crear usuario auth en Supabase

Ejecutar en el SQL Editor de Supabase para crear un usuario cuyo `id` coincida con el UUID hardcoded existente (`f47ac10b-58cc-4372-a567-0e02b2c3d479`), evitando migrar datos:

```sql
INSERT INTO auth.users (
  id, instance_id, email, encrypted_password,
  email_confirmed_at, created_at, updated_at, aud, role
) VALUES (
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  '00000000-0000-0000-0000-000000000000',
  'EMAIL_DEL_USUARIO',
  crypt('PASSWORD_DEL_USUARIO', gen_salt('bf')),
  NOW(), NOW(), NOW(), 'authenticated', 'authenticated'
);

INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
) VALUES (
  gen_random_uuid(),
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  jsonb_build_object('sub', 'f47ac10b-58cc-4372-a567-0e02b2c3d479', 'email', 'EMAIL_DEL_USUARIO'),
  'email', 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  NOW(), NOW(), NOW()
);
```

> El usuario debe proporcionar su email y contraseña para reemplazar los placeholders.

## Paso 2: Crear `js/auth.js` (archivo nuevo)

Módulo de autenticación con:

- **`usuarioActual`** — variable de módulo con el usuario logueado
- **`obtenerUserId()`** — reemplaza `CONFIG.USER_ID` en todo el código. Retorna `usuarioActual.id`, lanza error si no hay sesión
- **`verificarSesion()`** — llama `db.auth.getSession()`, si hay sesión muestra la app, si no muestra login
- **`iniciarSesion(email, password)`** — llama `db.auth.signInWithPassword()`, retorna `{ ok, mensaje }`
- **`cerrarSesion()`** — llama `db.auth.signOut()`, limpia estado y muestra login
- **`mostrarApp()` / `mostrarLogin()`** — toggle entre `#pantalla-login` y `#app-container`
- **`db.auth.onAuthStateChange()`** — escucha cambios de sesión (expiración, logout en otra pestaña)

La sesión se persiste automáticamente en `localStorage` por Supabase JS v2.

## Paso 3: Login UI en `index.html`

**3a.** Agregar pantalla de login antes del `<header>` (línea 15):

```html
<div id="pantalla-login" class="login-screen">
  <div class="login-card">
    <h1>Finanzas Personales</h1>
    <p class="login-subtitle">Inicia sesion para continuar</p>
    <form id="form-login">
      <div class="form-group">
        <label>Correo electronico</label>
        <input type="email" id="login-email" required placeholder="tu@email.com">
      </div>
      <div class="form-group">
        <label>Contraseña</label>
        <input type="password" id="login-password" required>
      </div>
      <div id="login-error" class="login-error" style="display:none;"></div>
      <button type="submit" class="btn btn-primary login-btn">Iniciar Sesion</button>
    </form>
  </div>
</div>
```

**3b.** Envolver todo el contenido existente (`<header>` hasta `<div id="toast">`) en:
```html
<div id="app-container" style="display:none;">
  <!-- contenido existente -->
</div>
```

**3c.** Agregar botón "Salir" en `.header-right` (index.html:25):
```html
<button class="btn btn-secondary" id="btn-cerrar-sesion">Salir</button>
```

**3d.** Agregar `auth.js` en scripts (index.html:504), después de `supabase.js` y antes de `utils.js`:
```html
<script src="js/auth.js"></script>
```

## Paso 4: CSS para login en `css/styles.css`

Agregar estilos para `.login-screen`, `.login-card`, `.login-btn`, `.login-error` usando las variables CSS existentes del tema oscuro (--bg-primary, --bg-card, --border, --text-primary, --text-secondary, --red).

## Paso 5: Reemplazar `CONFIG.USER_ID` → `obtenerUserId()`

Reemplazo mecánico en todos los archivos (25 ocurrencias):

| Archivo | Ocurrencias | Líneas |
|---------|-------------|--------|
| js/periodos.js | 11 | 8, 28, 52, 74, 131, 137, 194, 198, 230, 244, 258 |
| js/gastos.js | 5 | 9, 20, 31, 75, 573 |
| js/ingresos.js | 3 | 8, 19, 41 |
| js/fijos-page.js | 4 | 19, 198, 228, 381 |
| js/tarjetas-page.js | 1 | 125 |
| js/dashboard.js | 1 | 163 |

Eliminar `USER_ID` de `CONFIG` en js/config.js (dejar solo `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `DIA_CORTE_DEFAULT`).

**Nota sobre el RPC `balance_mensual`:** en dashboard.js:163 se pasa `p_user_id`. Cambiar a `obtenerUserId()` o, si se actualiza el RPC para usar `auth.uid()`, eliminar ese parámetro.

## Paso 6: Cambiar flujo de inicialización en `dashboard.js`

Reemplazar la línea 272:
```javascript
// ANTES:
document.addEventListener('DOMContentLoaded', inicializarApp);

// DESPUÉS:
document.addEventListener('DOMContentLoaded', async () => {
  // Eventos de login/logout
  document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const errorEl = document.getElementById('login-error');
    errorEl.style.display = 'none';
    const resultado = await iniciarSesion(email, password);
    if (resultado.ok) {
      await inicializarApp();
    } else {
      errorEl.textContent = resultado.mensaje;
      errorEl.style.display = 'block';
    }
  });
  document.getElementById('btn-cerrar-sesion').addEventListener('click', cerrarSesion);

  // Verificar sesión existente
  const autenticado = await verificarSesion();
  if (autenticado) await inicializarApp();
});
```

## Paso 7: Habilitar RLS y políticas (SQL en Supabase)

**Ejecutar DESPUÉS de que el frontend con auth esté desplegado y funcionando.** Si se activa RLS antes, las queries sin auth retornarán vacío.

```sql
-- Habilitar RLS en las 8 tablas
ALTER TABLE gastos ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingresos ENABLE ROW LEVEL SECURITY;
ALTER TABLE periodos ENABLE ROW LEVEL SECURITY;
ALTER TABLE categorias_gasto ENABLE ROW LEVEL SECURITY;
ALTER TABLE categorias_ingreso ENABLE ROW LEVEL SECURITY;
ALTER TABLE tarjetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE config_gastos_fijos ENABLE ROW LEVEL SECURITY;
ALTER TABLE config_ingresos_fijos ENABLE ROW LEVEL SECURITY;

-- Políticas: cada usuario solo ve/modifica sus datos
CREATE POLICY "users_own_data" ON gastos
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_own_data" ON ingresos
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_own_data" ON periodos
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_own_data" ON categorias_gasto
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_own_data" ON categorias_ingreso
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_own_data" ON tarjetas
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_own_data" ON config_gastos_fijos
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_own_data" ON config_ingresos_fijos
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
```

---

## Archivos a modificar

| Archivo | Cambio |
|---------|--------|
| **js/auth.js** (NUEVO) | Módulo completo de autenticación |
| js/config.js | Eliminar `USER_ID` |
| js/dashboard.js | Nuevo flujo init con verificarSesion(), eventos login/logout, reemplazar CONFIG.USER_ID |
| js/periodos.js | 11× CONFIG.USER_ID → obtenerUserId() |
| js/gastos.js | 5× CONFIG.USER_ID → obtenerUserId() |
| js/ingresos.js | 3× CONFIG.USER_ID → obtenerUserId() |
| js/fijos-page.js | 4× CONFIG.USER_ID → obtenerUserId() |
| js/tarjetas-page.js | 1× CONFIG.USER_ID → obtenerUserId() |
| index.html | Pantalla login, app-container wrapper, botón salir, script auth.js |
| css/styles.css | Estilos login screen |

## Orden de ejecución

1. **Paso 1** — Crear usuario auth (SQL) → no rompe nada
2. **Pasos 2-6** — Deploy frontend completo (auth.js + HTML + CSS + reemplazo USER_ID) → todo junto
3. **Verificar** que login funciona y la app carga datos correctamente
4. **Paso 7** — Habilitar RLS (SQL) → solo después de verificar auth
5. **Verificar** que todo sigue funcionando con RLS activo

## Verificación

1. Login con email/password → dashboard carga con datos del usuario
2. Refresh de página → sesión persiste, no pide login de nuevo
3. Logout → vuelve a pantalla de login, no se ven datos
4. Con RLS activo: abrir DevTools > Console > ejecutar query directo con anon key sin auth → debe retornar vacío
5. CRUD completo (crear gasto, ingreso, nuevo mes) → funciona con auth
6. Probar con sesión expirada → redirige a login
