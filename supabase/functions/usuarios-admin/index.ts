import { createClient } from 'jsr:@supabase/supabase-js@2';

// Email del único usuario con permisos de administración. Mantener sincronizado
// con la lista real de admins del panel. Si necesitás varios admins, cambiá esta
// constante por un Set<string> y/o leelo de una tabla.
const ADMIN_EMAIL = 'willadrosi@gmail.com';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// Validación de email "razonable": tiene @, tiene texto antes y después, y
// el sufijo tiene punto. No intenta ser RFC-compliant — solo filtrar basura obvia
// antes de pegarle a la Admin API.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LEN = 6;
const MAX_NOMBRE_LEN = 60;
// Defensa en profundidad: validar formato UUID v4 antes de pegarle a la
// Admin API. El frontend ya filtra, pero si alguien invoca la función con un
// "id" arbitrario, al menos no se inyecta en la query.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonError({ error: 'Método no permitido' }, 405);
  }

  // 1) Autenticación: validar JWT del caller con la API pública de Supabase.
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonError({ error: 'Falta el header de autorización' }, 401);
  }

  const callerClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } }
  );

  const { data: userData, error: authError } = await callerClient.auth.getUser();
  if (authError || !userData?.user) {
    return jsonError({ error: 'Sesión inválida o expirada' }, 401);
  }
  const caller = userData.user;

  // 2) Autorización: solo el admin puede invocar esta función. Comparación
  // case-insensitive y trimmed para evitar falsos negativos por mayúsculas
  // o espacios colados al crear la cuenta.
  if (!caller.email || caller.email.trim().toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    return jsonError({ error: 'No tenés permisos para esta acción.' }, 403);
  }

  // 3) Cliente con service_role: bypasea RLS y permite operar la Admin API
  // (listUsers, createUser, updateUserById, etc.).
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!serviceRoleKey) {
    return jsonError({ error: 'Falta configuración del servidor.' }, 500);
  }
  const adminClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    serviceRoleKey,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

  // 4) Body: tolerar JSON malformado devolviendo 400, no 500.
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return jsonError({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action : '';
  if (!action) {
    return jsonError({ error: 'Falta el campo "action".' }, 400);
  }

  try {
    switch (action) {
      case 'listar':
        return await handleListar(adminClient);
      case 'crear':
        return await handleCrear(adminClient, body);
      case 'editar':
        return await handleEditar(adminClient, body);
      case 'cambiar_password':
        return await handleCambiarPassword(adminClient, body);
      case 'toggle_estado':
        return await handleToggleEstado(adminClient, body, caller.id);
      default:
        return jsonError({ error: `Acción desconocida: ${action}` }, 400);
    }
  } catch (err) {
    // Cualquier excepción no controlada (red, Admin API caída, etc.) se
    // traduce a 500 con mensaje genérico para no filtrar detalles internos.
    console.error(`[usuarios-admin] action=${action} error:`, err);
    return jsonError({ error: 'Error interno del servidor.' }, 500);
  }
});

// ---------- Handlers ----------

async function handleListar(adminClient: any) {
  // La Admin API pagina de a 1000. Si hay más, hay que iterar. Acumulamos en un
  // único array y devolvemos la misma forma de respuesta que antes.
  const perPage = 1000;
  const allUsers: any[] = [];
  let page = 1;
  while (true) {
    const { data, error } = await adminClient.auth.admin.listUsers({ perPage, page });
    if (error) {
      // No logueamos error.message porque puede contener emails u otra PII.
      console.error('[usuarios-admin] listUsers:', error.name || 'AuthError');
      return jsonError({ error: 'No se pudieron listar los usuarios.' }, 500);
    }
    const users = data?.users || [];
    allUsers.push(...users);
    if (users.length < perPage) break;
    page += 1;
  }

  const usuarios = allUsers.map((u: any) => ({
    id: u.id,
    email: u.email || '',
    nombre: u.user_metadata?.nombre || '',
    created_at: u.created_at || null,
    last_sign_in_at: u.last_sign_in_at || null,
    // banned_until viene como timestamp ISO; si está en el futuro o es
    // permanente, el usuario está desactivado.
    estado: isBanned(u.banned_until) ? 'Desactivado' : 'Activo',
  }));

  return jsonOk({ ok: true, usuarios });
}

async function handleCrear(adminClient: any, body: Record<string, unknown>) {
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  // El campo "nombre" debe existir en el body (aunque sea string vacío) según
  // el contrato; por eso validamos la presencia, no solo el contenido.
  const hasNombre = typeof body.nombre === 'string';
  const nombre = hasNombre ? (body.nombre as string) : '';

  if (!email || !EMAIL_RE.test(email)) {
    return jsonError({ error: 'El email no tiene un formato válido.' }, 400);
  }
  if (password.length < MIN_PASSWORD_LEN) {
    return jsonError({ error: `La contraseña debe tener al menos ${MIN_PASSWORD_LEN} caracteres.` }, 400);
  }
  if (!hasNombre) {
    return jsonError({ error: 'Falta el campo "nombre".' }, 400);
  }
  if (nombre.trim().length > MAX_NOMBRE_LEN) {
    return jsonError({ error: `El nombre no puede superar ${MAX_NOMBRE_LEN} caracteres.` }, 400);
  }

  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // el admin crea al usuario ya verificado, sin email de bienvenida
    user_metadata: { nombre },
  });

  if (error || !data?.user) {
    // Mapeos amables de errores típicos de la Admin API. Si no matchea ninguno,
    // caemos al mensaje genérico.
    const msg = (error?.message || '').toLowerCase();
    if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
      return jsonError({ error: 'Ya existe un usuario con ese email.' }, 400);
    }
    console.error('[usuarios-admin] createUser:', error?.name || 'AuthError');
    return jsonError({ error: 'No se pudo crear el usuario.' }, 500);
  }

  return jsonOk({
    ok: true,
    user: {
      id: data.user.id,
      email: data.user.email,
      nombre: data.user.user_metadata?.nombre || '',
    },
  });
}

async function handleEditar(adminClient: any, body: Record<string, unknown>) {
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) {
    return jsonError({ error: 'Falta el campo "id".' }, 400);
  }
  if (!UUID_RE.test(id)) {
    return jsonError({ error: 'El id no es válido.' }, 400);
  }
  // En "editar" solo permitimos cambiar el nombre por ahora. Si en el futuro
  // se quiere editar email u otros campos, ampliar el payload acá y en el
  // panel admin — siempre pasando por updateUserById.
  if (typeof body.nombre !== 'string') {
    return jsonError({ error: 'Falta el campo "nombre".' }, 400);
  }
  if ((body.nombre as string).trim().length > MAX_NOMBRE_LEN) {
    return jsonError({ error: `El nombre no puede superar ${MAX_NOMBRE_LEN} caracteres.` }, 400);
  }

  const { error } = await adminClient.auth.admin.updateUserById(id, {
    user_metadata: { nombre: body.nombre },
  });

  if (error) {
    console.error('[usuarios-admin] updateUserById (editar):', error.name || 'AuthError');
    return jsonError({ error: 'No se pudo actualizar el usuario.' }, 500);
  }

  return jsonOk({ ok: true });
}

async function handleCambiarPassword(adminClient: any, body: Record<string, unknown>) {
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!id) {
    return jsonError({ error: 'Falta el campo "id".' }, 400);
  }
  if (!UUID_RE.test(id)) {
    return jsonError({ error: 'El id no es válido.' }, 400);
  }
  if (password.length < MIN_PASSWORD_LEN) {
    return jsonError({ error: `La contraseña debe tener al menos ${MIN_PASSWORD_LEN} caracteres.` }, 400);
  }

  // Set directo desde el panel admin — NO dispara email de recuperación al
  // usuario, según el contrato. Si más adelante se quiere el flujo de
  // "reset por email", usar adminClient.auth.resetPasswordForEmail() o
  // generateLink() en una acción separada.
  const { error } = await adminClient.auth.admin.updateUserById(id, { password });

  if (error) {
    console.error('[usuarios-admin] updateUserById (password):', error.name || 'AuthError');
    return jsonError({ error: 'No se pudo cambiar la contraseña.' }, 500);
  }

  return jsonOk({ ok: true });
}

async function handleToggleEstado(
  adminClient: any,
  body: Record<string, unknown>,
  callerId: string,
) {
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) {
    return jsonError({ error: 'Falta el campo "id".' }, 400);
  }
  if (!UUID_RE.test(id)) {
    return jsonError({ error: 'El id no es válido.' }, 400);
  }
  if (typeof body.activar !== 'boolean') {
    return jsonError({ error: 'Falta el campo "activar" (booleano).' }, 400);
  }
  // Evitar que el admin se desactive a sí mismo: si lo banea, se queda afuera
  // del panel y no hay vuelta atrás desde la UI.
  if (body.activar === false && id === callerId) {
    return jsonError({ error: 'No podés desactivar tu propia cuenta.' }, 400);
  }

  // Supabase modela "ban" con un timestamp banned_until. Para desactivar
  // efectivamente al usuario ponemos 100 años (876000h); para reactivar,
  // 'none' limpia cualquier ban previo.
  const ban_duration = body.activar ? 'none' : '876000h';
  const { error } = await adminClient.auth.admin.updateUserById(id, { ban_duration });

  if (error) {
    console.error('[usuarios-admin] updateUserById (toggle):', error.name || 'AuthError');
    return jsonError({ error: 'No se pudo cambiar el estado del usuario.' }, 500);
  }

  return jsonOk({
    ok: true,
    estado: body.activar ? 'Activo' : 'Desactivado',
  });
}

// ---------- Helpers ----------

// Consideramos "baneado" si banned_until es un timestamp futuro (incluye el
// caso de 100 años usado por toggle_estado). Un string vacío, null o fecha
// pasada = usuario activo.
function isBanned(bannedUntil: unknown): boolean {
  if (!bannedUntil) return false;
  const t = new Date(String(bannedUntil));
  if (isNaN(t.getTime())) return false;
  return t.getTime() > Date.now();
}

function jsonOk(data: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function jsonError(data: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}
